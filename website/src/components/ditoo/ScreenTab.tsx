import { ClockIcon, CloudIcon, type Icon, ImageSquareIcon, LightbulbIcon, MusicNotesIcon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon, TextTIcon, WaveformIcon } from '@phosphor-icons/react';
import { LightEffect, MAX_BRIGHTNESS, MAX_CLOCK_STYLE, MAX_MARQUEE_LENGTH, MAX_VISUALIZER, MAX_VOLUME, SLOT_COUNT } from 'ditoo-pro-controller';
import { type ReactNode, useEffect, useState } from 'react';
import { rgbOf } from '../../lib/colors';
import { clearSlot, ditooClient, latest, onDitoo, showSlot } from '../../lib/ditoo';
import { type Screen, updateDitoo, useDitoo } from '../../lib/ditooState';
import { loadDrawings, updateDrawing } from '../../lib/drawings';
import { failure, useLoad } from '../../lib/load';
import { loadSettings } from '../../lib/settings';
import { showError, showNotice } from '../../lib/toast';
import { card, inlineSelect, input, pressable, rowButton, rowDangerButton } from '../../lib/ui';
import { Chip } from '../MetricChip';
import ConfirmDialog from '../ui/ConfirmDialog';
import { Row, Section } from '../ui/List';
import Message from '../ui/Message';
import Slider from '../ui/Slider';
import Switch from '../ui/Switch';
import Warning from '../ui/Warning';
import { ColorRow } from './ColorPicker';
import Stepper from './Stepper';

// In the order the Ditoo Pro numbers its screens, then text, which isn't one of its own.
const TILES: { id: Screen; label: string; Icon: Icon }[] = [
  { id: 'clock', label: 'Clock', Icon: ClockIcon },
  { id: 'light', label: 'Light', Icon: LightbulbIcon },
  { id: 'cloud', label: 'Cloud', Icon: CloudIcon },
  { id: 'visualizer', label: 'Visualizer', Icon: WaveformIcon },
  { id: 'custom', label: 'Custom', Icon: ImageSquareIcon },
  { id: 'lyrics', label: 'Song Title', Icon: MusicNotesIcon },
  { id: 'marquee', label: 'Text', Icon: TextTIcon },
];

const NOTES: Partial<Record<Screen, ReactNode>> = {
  cloud: 'Shows the gallery designs that are already on the Ditoo Pro.',
  lyrics: 'Shows the title of the song playing over Bluetooth.',
  marquee: <Warning>Shows until you switch screens.</Warning>,
};

const EFFECTS = Object.keys(LightEffect) as (keyof typeof LightEffect)[];

const PLAY_POLL_MS = 10000;
// The text starts over each time it's sent, so it waits until you pause typing.
const TYPING_MS = 600;

// What it showed before it was turned off, to go back to.
let before: Screen = 'clock';

// How each screen looks. The Ditoo Pro can't tell, so the last choice is kept in this browser.
interface Look {
  clockStyle: number;
  clockColor: number;
  weather: boolean;
  temperature: boolean;
  date: boolean;
  lightColor: number;
  effect: number;
  visualizer: number;
  marquee: string;
  marqueeColor: number;
  marqueeSpeed: number;
}

const LOOK = 'ditoo-look';
const DEFAULT_LOOK: Look = {
  clockStyle: 0,
  clockColor: 0xffffff,
  weather: true,
  temperature: true,
  date: false,
  lightColor: 0xffffff,
  effect: LightEffect.Plain,
  visualizer: 0,
  marquee: 'Hello',
  marqueeColor: 0xffffff,
  marqueeSpeed: 15,
};

const storedLook = (): Look => {
  try {
    return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(LOOK) ?? '{}') };
  } catch {
    return DEFAULT_LOOK;
  }
};

const show = latest<{ screen: Screen; look: Look }>((client, { screen, look }) => {
  switch (screen) {
    case 'clock':
      return client.showClock(look.clockStyle, rgbOf(look.clockColor), { weather: look.weather, temperature: look.temperature, date: look.date });
    case 'light':
      return client.showLight(rgbOf(look.lightColor), undefined, look.effect);
    case 'cloud':
      return client.showCloud();
    case 'visualizer':
      return client.showVisualizer(look.visualizer);
    case 'custom':
      return client.showCustom();
    case 'marquee':
      return client.showMarquee(look.marquee, { color: rgbOf(look.marqueeColor), speed: look.marqueeSpeed });
    case 'lyrics':
      return client.showLyrics();
    case 'off':
      return client.screenOff();
  }
});

const sendBrightness = latest<number>((client, value) => client.setBrightness(value));
const sendVolume = latest<number>((client, value) => client.setVolume(value));

const musicButton = 'inline-flex size-11 items-center justify-center rounded-full transition hover:bg-fill active:scale-90';

// As wide as "Showing", so what's next to it stays in place.
function ShowButton({ shown, onClick }: { shown: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${rowButton} min-w-20 text-right`} disabled={shown} onClick={onClick}>
      {shown ? 'Showing' : 'Show'}
    </button>
  );
}

export default function ScreenTab() {
  const ditoo = useDitoo();
  const [look, setLook] = useState(storedLook);
  const [text, setText] = useState(look.marquee);
  const settings = useLoad(loadSettings);
  const drawings = useLoad(loadDrawings);
  const [clearing, setClearing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const off = ditoo.screen === 'off';
  const slots = Array.from({ length: SLOT_COUNT }, (_, slot) => drawings.data?.find((drawing) => drawing.slot === slot));

  // The music can also start or stop on the phone.
  useEffect(() => {
    const poll = setInterval(async () => {
      if (document.visibilityState !== 'visible') {
        return;
      }

      const playing = await ditooClient()
        ?.getPlayStatus()
        .catch(() => null);

      if (typeof playing === 'boolean') {
        updateDitoo({ playing });
      }
    }, PLAY_POLL_MS);

    return () => clearInterval(poll);
  }, []);

  const pick = (screen: Screen) => {
    if (screen === 'off' && ditoo.screen) {
      before = ditoo.screen;
    }

    updateDitoo({ screen });
    show({ screen, look });
  };

  const change = (next: Partial<Look>) => {
    const updated = { ...look, ...next };
    setLook(updated);

    try {
      localStorage.setItem(LOOK, JSON.stringify(updated));
    } catch {}

    if (ditoo.screen) {
      show({ screen: ditoo.screen, look: updated });
    }
  };

  const showText = () => {
    const marquee = text.trim();

    if (marquee && marquee !== look.marquee) {
      change({ marquee });
    }
  };

  useEffect(() => {
    if (ditoo.screen !== 'marquee') {
      return;
    }

    const timer = setTimeout(showText, TYPING_MS);
    return () => clearTimeout(timer);
  }, [text, look, ditoo.screen]);

  const clear = async (slot: number) => {
    setBusy(true);

    if (await clearSlot(slot)) {
      try {
        await updateDrawing(slots[slot]!.id, { slot: null });
        showNotice(`Cleared slot ${slot + 1}`);
      } catch (e) {
        showError(failure(e));
      }

      drawings.reload();
      setClearing(null);
    }

    setBusy(false);
  };

  const play = async (playing: boolean) => {
    updateDitoo({ playing });
    await onDitoo((client) => client.setPlayStatus(playing));
  };

  return (
    <>
      <Message error={drawings.error} />
      <Section>
        <Row label="Screen" detail={off ? 'Off' : 'On'} trailing={<Switch label="Screen" checked={!off} onChange={(on) => pick(on ? before : 'off')} />} />
        <Slider
          label="Brightness"
          min={0}
          max={MAX_BRIGHTNESS}
          value={ditoo.brightness ?? 0}
          text={ditoo.brightness === null ? '–' : `${ditoo.brightness}%`}
          disabled={off}
          onChange={(brightness) => {
            updateDitoo({ brightness });
            sendBrightness(brightness);
          }}
        />
      </Section>
      <div role="group" aria-label="Screens" className="mt-6 grid grid-cols-3 gap-3 md:grid-cols-4">
        {TILES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={ditoo.screen === id}
            disabled={off}
            onClick={() => pick(id)}
            className={`${card} ${pressable} flex min-w-0 items-center gap-2.5 p-3 text-left text-subheadline font-semibold ring-accent disabled:pointer-events-none disabled:opacity-40 aria-pressed:ring-2 max-sm:flex-col max-sm:items-start max-sm:gap-1.5 max-sm:text-footnote sm:p-4`}
          >
            <Chip icon={Icon} color="var(--accent)" small />
            {label}
          </button>
        ))}
      </div>
      {ditoo.screen && NOTES[ditoo.screen] && <p className="mt-2 px-4 text-footnote text-muted">{NOTES[ditoo.screen]}</p>}

      {ditoo.screen === 'clock' && (
        <Section
          title="Clock"
          footer={
            <>
              The clock takes turns showing the time and what's turned on here.
              {settings.data && !settings.data.weather_location && (
                <>
                  {' '}
                  Choose a location in{' '}
                  <a href="/ditoo/settings/" className="text-accent">
                    Settings
                  </a>{' '}
                  for the weather and temperature.
                </>
              )}
            </>
          }
        >
          <Row label="Style" trailing={<Stepper label="Style" value={look.clockStyle} count={MAX_CLOCK_STYLE + 1} onChange={(clockStyle) => change({ clockStyle })} />} />
          <ColorRow label="Colour" value={look.clockColor} onChange={(clockColor) => change({ clockColor })} />
          <Row label="Weather" trailing={<Switch label="Weather" checked={look.weather} onChange={(on) => change({ weather: on })} />} />
          <Row label="Temperature" trailing={<Switch label="Temperature" checked={look.temperature} onChange={(on) => change({ temperature: on })} />} />
          <Row label="Date" trailing={<Switch label="Date" checked={look.date} onChange={(date) => change({ date })} />} />
        </Section>
      )}

      {ditoo.screen === 'light' && (
        <Section title="Light">
          <Row
            label="Effect"
            trailing={
              <select aria-label="Effect" className={inlineSelect} value={look.effect} onChange={(event) => change({ effect: Number(event.target.value) })}>
                {EFFECTS.map((name) => (
                  <option key={name} value={LightEffect[name]}>
                    {name}
                  </option>
                ))}
              </select>
            }
          />
          {look.effect === LightEffect.Plain && <ColorRow label="Colour" value={look.lightColor} onChange={(lightColor) => change({ lightColor })} />}
        </Section>
      )}

      {ditoo.screen === 'visualizer' && (
        <Section title="Visualizer" footer="Moves with the music once something plays.">
          <Row label="Style" trailing={<Stepper label="Style" value={look.visualizer} count={MAX_VISUALIZER + 1} onChange={(visualizer) => change({ visualizer })} />} />
        </Section>
      )}

      {ditoo.screen === 'custom' && (
        <Section title="Custom" footer="Slots stay on the Ditoo Pro, also when it's turned off. Fill them from Draw.">
          {slots.map((drawing, slot) => (
            <Row
              key={slot}
              label={
                <>
                  <span className="block">Slot {slot + 1}</span>
                  {drawing && <span className="block truncate text-footnote text-muted">{drawing.name}</span>}
                </>
              }
              trailing={
                <span className="flex items-center">
                  {drawing && (
                    <button type="button" className={rowDangerButton} onClick={() => setClearing(slot)}>
                      Clear
                    </button>
                  )}
                  <ShowButton shown={ditoo.slot === slot} onClick={() => showSlot(slot)} />
                </span>
              }
            />
          ))}
        </Section>
      )}

      {ditoo.screen === 'marquee' && (
        <Section title="Text" footer="To keep text on the Ditoo Pro, make it in Draw and add it to Custom.">
          <div className="px-4 py-2.5">
            <input
              aria-label="Your text"
              className={input}
              value={text}
              maxLength={MAX_MARQUEE_LENGTH}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
              onBlur={() => (text.trim() ? showText() : setText(look.marquee))}
            />
          </div>
          <ColorRow label="Colour" value={look.marqueeColor} onChange={(marqueeColor) => change({ marqueeColor })} />
          <Slider
            label="Speed"
            min={1}
            max={30}
            value={look.marqueeSpeed}
            text={look.marqueeSpeed < 10 ? 'Slow' : look.marqueeSpeed < 21 ? 'Medium' : 'Fast'}
            onChange={(marqueeSpeed) => change({ marqueeSpeed })}
          />
        </Section>
      )}

      <Section title="Music">
        <Row
          label={
            <>
              <span className="block">{ditoo.playing ? 'Playing' : 'Paused'}</span>
              <span className="block text-footnote text-muted">Over Bluetooth</span>
            </>
          }
          trailing={
            <span className="flex items-center gap-1">
              <button type="button" className={musicButton} aria-label="Previous track" onClick={() => onDitoo((client) => client.previousTrack())}>
                <SkipBackIcon weight="fill" className="size-5.5" aria-hidden="true" />
              </button>
              <button type="button" className={`${musicButton} bg-accent/10 text-accent`} aria-label={ditoo.playing ? 'Pause' : 'Play'} onClick={() => play(!ditoo.playing)}>
                {ditoo.playing ? <PauseIcon weight="fill" className="size-5.5" aria-hidden="true" /> : <PlayIcon weight="fill" className="size-5.5" aria-hidden="true" />}
              </button>
              <button type="button" className={musicButton} aria-label="Next track" onClick={() => onDitoo((client) => client.nextTrack())}>
                <SkipForwardIcon weight="fill" className="size-5.5" aria-hidden="true" />
              </button>
            </span>
          }
        />
        <Slider
          label="Volume"
          min={0}
          max={MAX_VOLUME}
          value={ditoo.volume ?? 0}
          text={ditoo.volume === null ? '–' : String(ditoo.volume)}
          onChange={(volume) => {
            updateDitoo({ volume });
            sendVolume(volume);
          }}
        />
      </Section>

      <ConfirmDialog
        open={clearing !== null}
        title={`Clear slot ${(clearing ?? 0) + 1}?`}
        confirm="Clear"
        busy={busy}
        onClose={() => setClearing(null)}
        onConfirm={() => clearing !== null && clear(clearing)}
      >
        {clearing !== null && slots[clearing]?.name} stays in your drawings.
      </ConfirmDialog>
    </>
  );
}