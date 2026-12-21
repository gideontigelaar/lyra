import type { Frame } from './drawings';

// The LEDs from one to another, as a fast stroke skips some.
export const line = (from: number, to: number) => {
  const [x, y] = [from % 16, Math.floor(from / 16)];
  const [dx, dy] = [(to % 16) - x, Math.floor(to / 16) - y];
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  return Array.from({ length: steps + 1 }, (_, i) => Math.round(y + (dy * i) / steps) * 16 + Math.round(x + (dx * i) / steps));
};

// Colours the whole area of one colour around an LED.
export const fill = (frame: Frame, start: number, color: number) => {
  const target = frame[start];

  if (target === color) {
    return frame;
  }

  const next = frame.slice();
  const stack = [start];

  while (stack.length) {
    const at = stack.pop()!;

    if (next[at] !== target) {
      continue;
    }

    next[at] = color;
    const x = at % 16;
    x > 0 && stack.push(at - 1);
    x < 15 && stack.push(at + 1);
    at >= 16 && stack.push(at - 16);
    at < 240 && stack.push(at + 16);
  }

  return next;
};