import { LightEffect } from 'ditoo-pro-controller';
import { rgbOf } from './colors';
import type { Ditoo } from './ditoo';
import type { Screen } from './ditooState';

// How each screen looks. The Ditoo Pro can't tell, so the last choice is kept in this browser.
export interface Look {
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

export const storedLook = (): Look => {
  try {
    return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(LOOK) ?? '{}') };
  } catch {
    return DEFAULT_LOOK;
  }
};

export const storeLook = (look: Look) => {
  try {
    localStorage.setItem(LOOK, JSON.stringify(look));
  } catch {}
};

export const showScreen = (client: Ditoo, screen: Screen, look: Look) => {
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
};