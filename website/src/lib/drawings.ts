import { api } from './api';

// A frame is 256 colours as 0xrrggbb, row by row from the top left. Black is an LED that's off.
export type Frame = number[];

export interface Drawing {
  id: number;
  name: string;
  frames: Frame[];
  frame_ms: number;
  slot: number | null;
}

export const MAX_FRAMES = 60;

export const blankFrame = (): Frame => new Array(256).fill(0);

// 768 bytes, as the library takes them.
export const toRgb = (frame: Frame) => {
  const rgb = new Uint8Array(768);
  frame.forEach((color, i) => rgb.set([color >> 16, (color >> 8) & 0xff, color & 0xff], i * 3));
  return rgb;
};

export const fromRgb = (rgb: Uint8Array): Frame => Array.from({ length: 256 }, (_, i) => (rgb[i * 3] << 16) | (rgb[i * 3 + 1] << 8) | rgb[i * 3 + 2]);

const encodeFrame = (frame: Frame) => frame.map((color) => color.toString(16).padStart(6, '0')).join('');

const decodeFrame = (text: string): Frame => Array.from({ length: 256 }, (_, i) => parseInt(text.slice(i * 6, i * 6 + 6), 16));

export const loadDrawings = async () =>
  (await api<{ drawings: (Omit<Drawing, 'frames'> & { frames: string[] })[] }>('/drawings')).drawings.map((drawing) => ({ ...drawing, frames: drawing.frames.map(decodeFrame) }));

export const createDrawing = (name: string, frames: Frame[], frameMs: number) => api<{ id: number }>('/drawings', 'POST', { name, frames: frames.map(encodeFrame), frame_ms: frameMs });

export const updateDrawing = (id: number, change: { name?: string; frames?: Frame[]; frameMs?: number; slot?: number | null }) =>
  api(`/drawings/${id}`, 'PATCH', {
    ...(change.name !== undefined && { name: change.name }),
    ...(change.frames && { frames: change.frames.map(encodeFrame) }),
    ...(change.frameMs !== undefined && { frame_ms: change.frameMs }),
    ...(change.slot !== undefined && { slot: change.slot }),
  });

export const deleteDrawing = (id: number) => api(`/drawings/${id}`, 'DELETE');