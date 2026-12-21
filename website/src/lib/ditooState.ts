import { useSyncExternalStore } from 'react';
import { isDemo } from './session';
import type { CurrentWeather } from './weather';

// The Ditoo Pro stays connected while you move between tabs, as the page doesn't reload, so this lives outside the pages.

export type Screen = 'clock' | 'light' | 'cloud' | 'visualizer' | 'custom' | 'lyrics' | 'off';

export interface DitooState {
  status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  name: string | null;
  connectedAt: number | null;
  firmware: number | null;
  // What it shows, as far as Lyra knows. Pictures and text show none.
  screen: Screen | null;
  // The Custom slot it shows, once one is picked here.
  slot: number | null;
  brightness: number | null;
  volume: number | null;
  playing: boolean | null;
  weather: (CurrentWeather & { location: string }) | null;
}

export const emptyDitoo: DitooState = { status: 'disconnected', name: null, connectedAt: null, firmware: null, screen: null, slot: null, brightness: null, volume: null, playing: null, weather: null };

let state = emptyDitoo;
const listeners = new Set<() => void>();

export const ditooState = () => state;

export const updateDitoo = (change: Partial<DitooState>) => {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDitoo = () => useSyncExternalStore(subscribe, ditooState);

// Only Chromium browsers on a computer or Android have Web Bluetooth. The demo doesn't need it.
export const ditooSupported = () => 'bluetooth' in navigator || isDemo();