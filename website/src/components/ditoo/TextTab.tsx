import { GLYPH_HEIGHT, MAX_MARQUEE_LENGTH, glyphColumns, measureText, renderText } from 'ditoo-pro-controller';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { rgbOf } from '../../lib/colors';
import { ditooClient, ditooFailure } from '../../lib/ditoo';
import { updateDitoo } from '../../lib/ditooState';
import { type Frame, fromRgb } from '../../lib/drawings';
import { showError } from '../../lib/toast';
import { group, input, label as labelClass } from '../../lib/ui';
import Segmented from '../ui/Segmented';
import Slider from '../ui/Slider';
import { ColorRow } from './ColorPicker';
import Matrix from './Matrix';
import SendButton from './SendButton';

// Pixel text is drawn here and sent like a drawing. For a marquee the letters go over at twice the size, and the Ditoo Pro scrolls them itself.
const KINDS = ['pixel', 'marquee'] as const;
type Kind = (typeof KINDS)[number];

// What you typed stays while you switch sections or tabs, until the page reloads.
let kept: { kind: Kind; text: string; color: number; speed: number } = { kind: 'pixel', text: 'Hello', color: 0xffffff, speed: 18 };

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Time per pixel of scrolling, from 160 ms at speed 1 to 15 ms at 30. Speed 21 is the library's 60 ms.
const pixelMs = (speed: number) => 165 - speed * 5;

// The Ditoo Pro doesn't say how fast a speed is, so the preview guesses.
const marqueeMs = (speed: number) => 200 - speed * 6;

// Each letter fills 16 columns, as the marquee sends them: the 5x7 font at double size, in the middle.
const marqueeColumns = (text: string) =>
  [...text].flatMap((char) => {
    const cell = new Array<number>(16).fill(0);
    const columns = glyphColumns(char);
    const left = Math.floor((16 - 2 * columns.length) / 2);

    columns.forEach((bits, x) => {
      let column = 0;

      for (let y = 0; y < GLYPH_HEIGHT; y++) {
        if (bits & (1 << y)) {
          column |= 3 << (2 * y + 1);
        }
      }

      cell[left + 2 * x] = column;
      cell[left + 2 * x + 1] = column;
    });

    return cell;
  });

const marqueeFrame = (columns: number[], x: number, color: number): Frame =>
  Array.from({ length: 256 }, (_, i) => {
    const column = columns[(i % 16) - x];
    return column !== undefined && column & (1 << Math.floor(i / 16)) ? color : 0;
  });

export default function TextTab() {
  const [kind, setKind] = useState(kept.kind);
  const [text, setText] = useState(kept.text);
  const [color, setColor] = useState(kept.color);
  const [speed, setSpeed] = useState(kept.speed);
  // Goes with its kind, so the other one starts from its first frame straight away.
  const [played, setPlayed] = useState({ kind, tick: 0 });
  const [upload, setUpload] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const id = useId();
  const shown = text || ' ';

  const frames = useMemo(
    () => (kind === 'pixel' ? renderText(shown, { color: rgbOf(color), timeMs: pixelMs(speed) }).map((frame) => ({ pixels: fromRgb(frame.pixels as Uint8Array), timeMs: frame.timeMs ?? 0 })) : null),
    [kind, shown, color, speed],
  );
  const columns = useMemo(() => marqueeColumns(shown), [shown]);
  const count = frames ? frames.length : 16 + columns.length;
  const tick = played.kind === kind ? played.tick % count : 0;

  useEffect(() => {
    kept = { kind, text, color, speed };
  }, [kind, text, color, speed]);

  // The preview plays like the Ditoo Pro would, and keeps going while you type or change the speed. With reduced motion it holds still, on the start of the text.
  useEffect(() => {
    if (reduced() || count < 2) {
      return;
    }

    const timer = setTimeout(() => setPlayed({ kind, tick: tick + 1 }), frames ? frames[tick].timeMs : marqueeMs(speed));
    return () => clearTimeout(timer);
  }, [kind, tick, frames, count, speed]);

  const pixels = frames ? frames[(reduced() ? Math.round((frames.length * 16) / (16 + measureText(shown))) : tick) % frames.length].pixels : marqueeFrame(columns, reduced() ? 0 : 16 - tick, color);

  const send = async () => {
    const client = ditooClient();

    if (!client) {
      return;
    }

    const controller = new AbortController();
    abort.current = controller;
    setUpload(0);

    try {
      if (kind === 'pixel') {
        await client.sendText(text, {
          color: rgbOf(color),
          timeMs: pixelMs(speed),
          signal: controller.signal,
          onProgress: ({ sentBytes, totalBytes }) => setUpload(sentBytes / totalBytes),
        });
      } else {
        await client.showMarquee(text, { color: rgbOf(color), speed });
      }

      updateDitoo({ screen: null });
      return true;
    } catch (e) {
      if (!controller.signal.aborted) {
        showError(ditooFailure(e));
      }
    } finally {
      abort.current = null;
      setUpload(null);
    }
  };

  return (
    <form className={`${group} md:flex`} onSubmit={(event) => event.preventDefault()}>
      <div className="flex items-center p-4 pb-0 md:pb-4">
        <Matrix pixels={pixels} label={`Preview of ${shown.trim() || 'the text'}`} className="mx-auto w-52" />
      </div>
      <div className="min-w-0 flex-1 md:border-l md:border-line">
        <div className="p-4">
          <Segmented label="Kind" options={KINDS} value={kind} onChange={setKind} text={(value) => ({ pixel: 'Pixel Text', marquee: 'Marquee' })[value]} />
          <label htmlFor={id} className={`${labelClass} mt-4`}>
            Text
          </label>
          <input id={id} className={input} value={text} maxLength={MAX_MARQUEE_LENGTH} placeholder="Hello" onChange={(event) => setText(event.target.value)} />
        </div>
        <div className="divide-y divide-line border-y border-line">
          <ColorRow label="Colour" value={color} onChange={setColor} />
          <Slider label="Speed" min={1} max={30} value={speed} text={speed < 10 ? 'Slow' : speed < 21 ? 'Medium' : 'Fast'} onChange={setSpeed} />
        </div>
        <div className="flex p-4">
          <SendButton submit label="Send to Ditoo Pro" frames={frames?.length ?? 1} sent={upload} disabled={!text.trim()} onSend={send} onCancel={() => abort.current?.abort()} />
        </div>
      </div>
    </form>
  );
}