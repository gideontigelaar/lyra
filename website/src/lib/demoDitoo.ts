import { DisplayMode, StartupChannel, type UploadOptions, encodeImageAnimation, renderText } from 'ditoo-pro-controller';
import type { Ditoo } from './ditoo';
import type { TemperatureUnit } from './units';
import type { CurrentWeather, WeatherLocation } from './weather';

// A pretend Ditoo Pro for the demo, with the same methods as the library's client. It keeps what you set until the page reloads.

const PACKET_BYTES = 256;
const PACKET_MS = 60;

// Pictures, text and the song title aren't one of its screens.
const NO_SCREEN = -1;

const upload = async (bytes: number, { signal, onProgress }: UploadOptions = {}) => {
  const totalPackets = Math.ceil(bytes / PACKET_BYTES);

  for (let sentPackets = 1; sentPackets <= totalPackets; sentPackets++) {
    await new Promise((resolve) => setTimeout(resolve, PACKET_MS));
    signal?.throwIfAborted();
    onProgress?.({ sentBytes: Math.min(sentPackets * PACKET_BYTES, bytes), totalBytes: bytes, sentPackets, totalPackets });
  }
};

export const createDemoDitoo = (): Ditoo => {
  const kept = {
    mode: DisplayMode.Clock as number,
    brightness: 60,
    volume: 8,
    playing: true,
    unit: 'celsius' as TemperatureUnit,
    hour24: true,
    startup: StartupChannel.Clock as number,
    powerOff: 60,
    sounds: 30,
    lastVolume: true,
  };
  const listeners = new Set<() => void>();
  let connected = false;

  const keep = async (change: Partial<typeof kept>) => {
    Object.assign(kept, change);
  };

  return {
    get connected() {
      return connected;
    },
    connect: async () => {
      connected = true;
    },
    disconnect: async () => {
      connected = false;
      listeners.forEach((listener) => listener());
    },
    onDisconnect: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: async () => ({ mode: kept.mode, brightness: kept.brightness, data: new Uint8Array() }),
    getFirmware: async () => [306007],
    showClock: () => keep({ mode: DisplayMode.Clock }),
    showLight: () => keep({ mode: DisplayMode.Light }),
    showCloud: () => keep({ mode: DisplayMode.Cloud }),
    showVisualizer: () => keep({ mode: DisplayMode.Visualizer }),
    showCustom: () => keep({ mode: DisplayMode.Custom }),
    showLyrics: () => keep({ mode: NO_SCREEN }),
    // Like the real one, which says Light when it's off.
    screenOff: () => keep({ mode: DisplayMode.Light }),
    setBrightness: (brightness) => keep({ brightness }),
    getVolume: async () => kept.volume,
    setVolume: (volume) => keep({ volume }),
    getPlayStatus: async () => kept.playing,
    setPlayStatus: (playing) => keep({ playing }),
    previousTrack: () => keep({ playing: true }),
    nextTrack: () => keep({ playing: true }),
    setDateTime: () => keep({}),
    setWeather: () => keep({}),
    getHour24: async () => kept.hour24,
    setHour24: (hour24) => keep({ hour24 }),
    getTemperatureUnit: async () => kept.unit,
    setTemperatureUnit: (unit) => keep({ unit }),
    getStartupChannel: async () => kept.startup,
    setStartupChannel: (startup) => keep({ startup }),
    getAutoPowerOff: async () => kept.powerOff,
    setAutoPowerOff: (powerOff) => keep({ powerOff }),
    getNotificationSound: async () => kept.sounds,
    setNotificationSound: (sounds) => keep({ sounds }),
    getRememberVolume: async () => kept.lastVolume,
    setRememberVolume: (lastVolume) => keep({ lastVolume }),
    sendStill: () => keep({ mode: NO_SCREEN }),
    sendFrames: async (frames, options) => {
      await upload(encodeImageAnimation(frames).length, options);
      kept.mode = NO_SCREEN;
    },
    sendText: async (text, options) => {
      await upload(encodeImageAnimation(renderText(text, options)).length, options);
      kept.mode = NO_SCREEN;
    },
    showMarquee: () => keep({ mode: NO_SCREEN }),
    saveSlot: (_slot, animation, options) => upload(animation.length, options),
    showSlot: () => keep({ mode: DisplayMode.Custom }),
    clearSlot: () => keep({}),
  };
};

const PLACES: [string, string, number, number][] = [
  ['Amsterdam', 'North Holland, Netherlands', 52.374, 4.89],
  ['Rotterdam', 'South Holland, Netherlands', 51.923, 4.479],
  ['Utrecht', 'Utrecht, Netherlands', 52.091, 5.122],
  ['Brussels', 'Brussels Capital, Belgium', 50.85, 4.349],
  ['Berlin', 'State of Berlin, Germany', 52.524, 13.411],
  ['Paris', 'Île-de-France, France', 48.853, 2.349],
  ['London', 'England, United Kingdom', 51.509, -0.126],
  ['Barcelona', 'Catalonia, Spain', 41.389, 2.159],
  ['Rome', 'Lazio, Italy', 41.892, 12.511],
  ['Stockholm', 'Stockholm, Sweden', 59.329, 18.069],
  ['New York', 'New York, United States', 40.714, -74.006],
  ['San Francisco', 'California, United States', 37.775, -122.419],
  ['Tokyo', 'Tokyo, Japan', 35.69, 139.692],
  ['Sydney', 'New South Wales, Australia', -33.868, 151.207],
];

export const demoLocations = (query: string): WeatherLocation[] =>
  PLACES.filter(([name]) => name.toLowerCase().startsWith(query.toLowerCase())).map(([name, region, latitude, longitude]) => ({ name, region, latitude, longitude }));

export const demoWeather: CurrentWeather = { celsius: 6.4, icon: 3 };