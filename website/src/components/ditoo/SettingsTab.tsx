import { StartupChannel } from 'ditoo-pro-controller';
import { useEffect, useState } from 'react';
import { type Ditoo, ditooClient, latest, onDitoo, refreshDitoo, sendTime, sendWeather } from '../../lib/ditoo';
import { type Screen, useDitoo } from '../../lib/ditooState';
import { formatDate, formatNumber } from '../../lib/format';
import { failure, useLoad } from '../../lib/load';
import { type UserSettings, loadSettings, saveSettings } from '../../lib/settings';
import { showError, showNotice } from '../../lib/toast';
import { inlineSelect } from '../../lib/ui';
import { TEMPERATURE_UNITS, type TemperatureUnit, converter } from '../../lib/units';
import { CONDITIONS } from '../../lib/weather';
import { timeZone } from '../../lib/zone';
import { placeOf } from '../../lib/zones';
import Fold from '../ui/Fold';
import { Row, Section } from '../ui/List';
import Message from '../ui/Message';
import Segmented from '../ui/Segmented';
import Slider from '../ui/Slider';
import Switch from '../ui/Switch';
import LocationDialog from './LocationDialog';

const STARTUP: [number, string][] = [
  [StartupChannel.Clock, 'Clock'],
  [StartupChannel.Light, 'Light'],
  [StartupChannel.Cloud, 'Cloud'],
  [StartupChannel.Visualizer, 'Visualizer'],
  [StartupChannel.Custom1, 'Custom slot 1'],
  [StartupChannel.Custom2, 'Custom slot 2'],
  [StartupChannel.Custom3, 'Custom slot 3'],
  // What Divoom's app calls it.
  [StartupChannel.Marquee, 'Atmosphere'],
];

const POWER_OFF: [number, string][] = [
  [0, 'Never'],
  [30, 'After 30 minutes'],
  [60, 'After 1 hour'],
  [120, 'After 2 hours'],
  [240, 'After 4 hours'],
  [480, 'After 8 hours'],
];

// Another time, set in Divoom's app, stays in the list too.
const powerOff = (minutes: number): [number, string][] => (POWER_OFF.some(([value]) => value === minutes) ? POWER_OFF : [...POWER_OFF, [minutes, `After ${minutes} minutes`]]);

const SCREEN_NAMES: Record<Screen, string> = { clock: 'Clock', light: 'Light', cloud: 'Cloud', visualizer: 'Visualizer', custom: 'Custom', marquee: 'Text', lyrics: 'Song Title', off: 'Off' };

// What the Ditoo Pro keeps itself. Each is read on its own, so one that doesn't answer only leaves its own row without a control.
interface Device {
  unit: TemperatureUnit | null;
  hour24: boolean | null;
  startup: number | null;
  powerOff: number | null;
  sounds: number | null;
  lastVolume: boolean | null;
}

const sendSounds = latest<number>((client, value) => client.setNotificationSound(value));

const readDevice = async (client: Ditoo): Promise<Device> => {
  const read = <T,>(command: () => Promise<T>) => command().catch(() => null);

  return {
    unit: await read(() => client.getTemperatureUnit()),
    hour24: await read(() => client.getHour24()),
    startup: await read(() => client.getStartupChannel()),
    powerOff: await read(() => client.getAutoPowerOff()),
    sounds: await read(() => client.getNotificationSound()),
    lastVolume: await read(() => client.getRememberVolume()),
  };
};

function Select({ label, options, value, onChange }: { label: string; options: [number, string][]; value: number; onChange: (value: number) => void }) {
  return (
    <select aria-label={label} className={inlineSelect} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {options.map(([option, name]) => (
        <option key={option} value={option}>
          {name}
        </option>
      ))}
    </select>
  );
}

export default function SettingsTab() {
  const ditoo = useDitoo();
  const settings = useLoad(loadSettings);
  const [changes, setChanges] = useState<Partial<UserSettings>>({});
  const [device, setDevice] = useState<Device | null>(null);
  const [locating, setLocating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const account = settings.data && { ...settings.data, ...changes };
  const location = account?.weather_location;
  const unplaced = Boolean(account) && !location;

  useEffect(() => {
    const client = ditooClient();

    if (client) {
      refreshDitoo();
      readDevice(client).then(setDevice);
    }
  }, [ditoo.connectedAt]);

  const changeAccount = async (next: Partial<UserSettings>) => {
    const before = { ...settings.data!, ...changes };
    setChanges((current) => ({ ...current, ...next }));

    try {
      await saveSettings(next);
      return true;
    } catch (e) {
      setChanges((current) => ({ ...current, ...Object.fromEntries(Object.keys(next).map((key) => [key, before[key as keyof UserSettings]])) }));
      showError(failure(e));
      return false;
    }
  };

  const change = async (next: Partial<Device>, command: (client: Ditoo) => Promise<void>) => {
    setDevice((current) => current && { ...current, ...next });
    const changed = await onDitoo((client) => command(client).then(() => true));
    const client = ditooClient();

    if (!changed && client) {
      setDevice(await readDevice(client));
    }
  };

  const sync = async () => {
    setSyncing(true);
    const done = [await sendTime(), location ? await sendWeather(location) : true];
    setSyncing(false);

    if (done.every(Boolean)) {
      showNotice(location ? 'Sent the time and weather' : 'Sent the time');
    }
  };

  const { weather } = ditoo;
  // In the unit the Ditoo Pro shows, not Lyra's own.
  const shown = converter('°C', device?.unit ?? 'celsius');

  const facts: [string, string | null][] = [
    ['Name', ditoo.name],
    ['Firmware', ditoo.firmware === null ? null : String(ditoo.firmware)],
    ['Screen', ditoo.screen ? SCREEN_NAMES[ditoo.screen] : 'Picture'],
    ['Connected', ditoo.connectedAt === null ? null : `Since ${formatDate(ditoo.connectedAt, 'time')}`],
  ];

  return (
    <>
      <Message error={settings.error} />
      <Section title="Time" footer={`Set Automatically uses your time zone, ${placeOf(timeZone())}, each time the Ditoo Pro connects.`}>
        <Row label="Set Automatically" trailing={account && <Switch label="Set time automatically" checked={account.ditoo_clock} onChange={(ditoo_clock) => changeAccount({ ditoo_clock })} />} />
        <Row
          label="24-Hour Clock"
          trailing={device?.hour24 != null && <Switch label="24-hour clock" checked={device.hour24} onChange={(hour24) => change({ hour24 }, (client) => client.setHour24(hour24))} />}
        />
      </Section>

      <Section
        title="Weather"
        footer={
          <>
            {unplaced ? 'Choose a location to show the weather on the clock.' : 'Update Automatically sends the weather when the Ditoo Pro connects and every 15 minutes after that.'} Weather data by{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="whitespace-nowrap text-accent">
              Open-Meteo.com
            </a>
            .
          </>
        }
      >
        <Row
          label="Update Automatically"
          trailing={account && <Switch label="Update weather automatically" checked={account.ditoo_weather} onChange={(ditoo_weather) => changeAccount({ ditoo_weather })} />}
        />
        <Row label="Location" detail={account && (location?.name ?? 'None')} onClick={() => setLocating(true)} />
        {weather && <Row label="Now" detail={`${formatNumber(shown.convert(weather.celsius), 0)}${shown.unit} · ${CONDITIONS[weather.icon]}`} />}
        <Row
          label="Temperature"
          trailing={
            device?.unit && (
              <Segmented
                compact
                label="Temperature unit"
                options={TEMPERATURE_UNITS}
                value={device.unit}
                onChange={(unit) => change({ unit }, (client) => client.setTemperatureUnit(unit))}
                text={(value) => ({ celsius: '°C', fahrenheit: '°F' })[value]}
              />
            )
          }
        />
      </Section>

      <Section>
        <Row label={<span className="text-accent">{unplaced ? 'Sync Time' : 'Sync Time and Weather'}</span>} detail={syncing ? 'Syncing…' : undefined} disabled={syncing} onClick={sync} />
      </Section>

      <Section title="Power">
        <Row
          label="Startup Screen"
          trailing={
            device?.startup != null && (
              <Select label="Startup screen" options={STARTUP} value={device.startup} onChange={(startup) => change({ startup }, (client) => client.setStartupChannel(startup))} />
            )
          }
        />
        <Row
          label="Auto Power Off"
          trailing={
            device?.powerOff != null && (
              <Select
                label="Auto power off"
                options={powerOff(device.powerOff)}
                value={device.powerOff}
                onChange={(minutes) => change({ powerOff: minutes }, (client) => client.setAutoPowerOff(minutes))}
              />
            )
          }
        />
      </Section>

      <Section title="Sound" footer="System Sounds are what the Ditoo Pro plays when it turns on or connects.">
        <Slider
          label="System Sounds"
          min={0}
          max={100}
          value={device?.sounds ?? 0}
          text={device?.sounds == null ? '–' : device.sounds ? `${device.sounds}%` : 'Off'}
          disabled={device?.sounds == null}
          onChange={(sounds) => {
            setDevice((current) => current && { ...current, sounds });
            sendSounds(sounds);
          }}
        />
        <Row
          label="Start at Last Volume"
          trailing={
            device?.lastVolume != null && (
              <Switch label="Start at last volume" checked={device.lastVolume} onChange={(lastVolume) => change({ lastVolume }, (client) => client.setRememberVolume(lastVolume))} />
            )
          }
        />
      </Section>

      <Fold title="Diagnostics" hint="Name, firmware, connection">
        <Section>
          {facts.map(([label, value]) => (
            <Row key={label} label={label} detail={value ?? '–'} />
          ))}
        </Section>
      </Fold>

      <LocationDialog
        open={locating}
        value={account?.weather_location ?? null}
        onClose={() => setLocating(false)}
        onPick={async (weather_location) => {
          setLocating(false);

          if (await changeAccount({ weather_location })) {
            sendWeather(weather_location);
          }
        }}
      />
    </>
  );
}