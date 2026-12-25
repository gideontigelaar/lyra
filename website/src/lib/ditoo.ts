import { type DeviceDateTime, DisplayMode, DitooClient, MAX_BRIGHTNESS, WebBluetoothTransport, requestDitooDevice } from 'ditoo-pro-controller';
import { type Screen, ditooState, emptyDitoo, updateDitoo } from './ditooState';
import { failure } from './load';
import { type Look, showScreen, storedBefore, storedLook } from './look';
import { isDemoDitoo } from './session';
import { loadSettings } from './settings';
import { showError } from './toast';
import { type WeatherLocation, currentWeather } from './weather';
import { wall } from './zone';

// What Lyra uses of the library's client. The demo has a pretend one with the same methods.
export type Ditoo = Pick<
  DitooClient,
  | 'connect'
  | 'connected'
  | 'disconnect'
  | 'onDisconnect'
  | 'getState'
  | 'getFirmware'
  | 'showClock'
  | 'showLight'
  | 'showCloud'
  | 'showVisualizer'
  | 'showLyrics'
  | 'screenOff'
  | 'setBrightness'
  | 'getVolume'
  | 'setVolume'
  | 'getPlayStatus'
  | 'setPlayStatus'
  | 'previousTrack'
  | 'nextTrack'
  | 'setDateTime'
  | 'setWeather'
  | 'getHour24'
  | 'setHour24'
  | 'getTemperatureUnit'
  | 'setTemperatureUnit'
  | 'getStartupChannel'
  | 'setStartupChannel'
  | 'getAutoPowerOff'
  | 'setAutoPowerOff'
  | 'getNotificationSound'
  | 'setNotificationSound'
  | 'getRememberVolume'
  | 'setRememberVolume'
  | 'sendStill'
  | 'sendFrames'
  | 'showMarquee'
  | 'saveSlot'
  | 'showSlot'
  | 'clearSlot'
>;

const WEATHER_MS = 15 * 60000;
// Turned on and off faster than it can switch, the Ditoo Pro may light up white instead.
const SWITCH_MS = 500;

const SCREENS: Record<number, Screen> = {
  [DisplayMode.Clock]: 'clock',
  [DisplayMode.Light]: 'light',
  [DisplayMode.Cloud]: 'cloud',
  [DisplayMode.Visualizer]: 'visualizer',
  [DisplayMode.Custom]: 'custom',
};

let client: Ditoo | null = null;
// Set while we close the link ourselves, so it isn't taken for a drop.
let leaving = false;
let weatherTimer = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const ditooClient = () => (client?.connected ? client : null);

// The library's own words for a missing answer are about Bluetooth packets.
export const ditooFailure = (e: unknown) => {
  const message = failure(e);
  return /timed out/i.test(message) ? "The Ditoo Pro didn't answer" : message;
};

// Runs a command, if the Ditoo Pro is connected. A failure shows as an alert, and what changed already goes back to what the Ditoo Pro says.
export const onDitoo = async <T>(command: (client: Ditoo) => Promise<T>): Promise<T | undefined> => {
  const connected = ditooClient();

  if (!connected) {
    return undefined;
  }

  try {
    return await command(connected);
  } catch (e) {
    showError(ditooFailure(e));
    refreshDitoo(true);
    return undefined;
  }
};

export const clearSlot = (slot: number) =>
  onDitoo(async (connected) => {
    await connected.clearSlot(slot);
    updateDitoo({ slot: ditooState().slot === slot ? null : ditooState().slot });
    return true;
  });

// For values that change fast, like a slider's: while one is on its way only the newest waits, so the Ditoo Pro never falls behind.
export const latest = <T>(send: (client: Ditoo, value: T) => Promise<void>) => {
  let next: { value: T } | null = null;

  const sender = async (value: T) => {
    next = { value };

    if (sender.busy) {
      return;
    }

    sender.busy = true;

    while (next) {
      const current = next.value;
      next = null;
      await onDitoo((connected) => send(connected, current));
    }

    sender.busy = false;
  };

  sender.busy = false;
  sender.drop = () => (next = null);
  return sender;
};

let shown: Screen | null = null;

export const show = latest<{ screen: Screen; look: Look; slot?: number }>(async (connected, { screen, look, slot }) => {
  await showScreen(connected, screen, look, slot);

  if (screen !== shown) {
    shown = screen;
    await sleep(SWITCH_MS);
  }
});

// For a drawing, which isn't one of its screens. A switch that still waits would hide it again.
export const leaveScreen = () => {
  show.drop();
  updateDitoo({ screen: null });
};

// The time in the account's time zone, as the Ditoo Pro has none.
const deviceTime = (): DeviceDateTime => {
  const now = new Date();
  const { year, month, day, hour, minute } = wall(now);
  return { year, month: month + 1, day, hour, minute, second: now.getSeconds() };
};

export const sendTime = () =>
  onDitoo(async (connected) => {
    await connected.setDateTime(deviceTime());
    return true;
  });

export const sendWeather = async (location: WeatherLocation) => {
  try {
    const weather = await currentWeather(location);
    await ditooClient()?.setWeather(weather.celsius, weather.icon);
    updateDitoo({ weather: { ...weather, location: location.name } });
    return true;
  } catch (e) {
    showError(`Couldn't update the weather: ${failure(e)}`);
    return false;
  }
};

// What the account's settings say to send when it connects.
const sync = async () => {
  const settings = await loadSettings().catch((e) => {
    showError(`Couldn't load your settings: ${failure(e)}`);
    return null;
  });

  if (settings?.ditoo_clock) {
    await sendTime();
  }

  if (settings?.ditoo_weather && settings.weather_location) {
    await sendWeather(settings.weather_location);
  }
};

// After a failed switch, what the Ditoo Pro says counts and not what you picked.
export const refreshDitoo = async (failed = false) => {
  const connected = ditooClient();

  if (!connected) {
    return;
  }

  const start = ditooState();
  const switching = show.busy && !failed;

  // Each on its own, so one the Ditoo Pro doesn't answer leaves the others.
  const read = <T>(command: () => Promise<T>) => command().catch(() => null);
  const deviceState = await read(() => connected.getState());
  const volume = await read(() => connected.getVolume());
  const playing = await read(() => connected.getPlayStatus());
  const firmware = start.firmware ?? (await read(() => connected.getFirmware()))?.[0] ?? null;

  const now = ditooState();
  let { screen } = now;

  // It says Light when it's off, and nothing we know for text, so those stay until it shows something else.
  if (deviceState?.mode === DisplayMode.Light && (screen === 'off' || (!screen && storedBefore()))) {
    screen = 'off';
  } else if (deviceState && !((screen === 'marquee' || screen === 'lyrics') && !SCREENS[deviceState.mode])) {
    screen = SCREENS[deviceState.mode] ?? null;
  }

  // What you changed while it was answering is newer than its answer.
  updateDitoo({
    screen: switching || show.busy || now.screen !== start.screen ? now.screen : screen,
    brightness: deviceState && now.brightness === start.brightness ? Math.min(deviceState.brightness, MAX_BRIGHTNESS) : now.brightness,
    volume: now.volume === start.volume ? (volume ?? now.volume) : now.volume,
    playing: now.playing === start.playing ? (playing ?? now.playing) : now.playing,
    firmware,
  });
};

const opened = async () => {
  updateDitoo({ status: 'connected', connectedAt: Date.now() });
  clearInterval(weatherTimer);
  weatherTimer = window.setInterval(async () => {
    const settings = await loadSettings().catch(() => null);

    if (settings?.ditoo_weather && settings.weather_location) {
      sendWeather(settings.weather_location);
    }
  }, WEATHER_MS);
  await refreshDitoo();

  // Something it can't name, like a picture from before, makes way for the clock.
  if (!ditooState().screen) {
    updateDitoo({ screen: 'clock' });
    await onDitoo((connected) => showScreen(connected, 'clock', storedLook()));
  }

  await sync();
};

const dropped = (lost: Ditoo) => {
  // While connecting, connectDitoo tries again itself.
  if (lost !== client || ditooState().status === 'connecting') {
    return;
  }

  clearInterval(weatherTimer);

  // The Ditoo Pro often doesn't answer the old link anymore, so connecting starts over with the chooser.
  if (!leaving) {
    client = null;
    showError(`Lost the connection to ${ditooState().name ?? 'the Ditoo Pro'}`);
  }

  updateDitoo({ ...emptyDitoo, name: ditooState().name });
};

// Null when the chooser was closed without picking one, which is no error.
const pickDitoo = async (): Promise<{ picked: Ditoo; name: string } | null> => {
  if (isDemoDitoo()) {
    const { createDemoDitoo } = await import('./demoDitoo');
    return { picked: createDemoDitoo(), name: 'DitooPro-Light' };
  }

  try {
    const device = await requestDitooDevice();
    return { picked: new DitooClient(new WebBluetoothTransport(device)), name: device.name ?? 'Ditoo Pro' };
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotFoundError') {
      return null;
    }

    throw e;
  }
};

export const connectDitoo = async () => {
  if (ditooState().status === 'connecting' || ditooState().status === 'connected') {
    return;
  }

  try {
    // The chooser needs the click that got here, so it comes before anything else that waits.
    if (!client) {
      const chosen = await pickDitoo();

      if (!chosen) {
        return;
      }

      const { picked, name } = chosen;
      picked.onDisconnect(() => dropped(picked));
      client = picked;
      updateDitoo({ name });
    }

    leaving = false;
    updateDitoo({ status: 'connecting' });

    try {
      await client.connect();
    } catch {
      // The first try right after the Ditoo Pro turns on often fails.
      await sleep(1000);
      await client.connect();
    }

    await opened();
  } catch (e) {
    // The next try shows the chooser again, in case it was the wrong one.
    client = null;
    updateDitoo({ status: 'disconnected' });
    showError(`Couldn't connect: ${ditooFailure(e)}`);
  }
};

export const disconnectDitoo = async () => {
  leaving = true;
  clearInterval(weatherTimer);
  await client?.disconnect();
  updateDitoo({ ...emptyDitoo, name: ditooState().name });
};

// The demo starts connected, so there's something to see.
if (isDemoDitoo()) {
  connectDitoo();
}