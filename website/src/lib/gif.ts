import type { Frame } from './drawings';

// A GIF that loops, each frame with its own colour table. A frame has 256 pixels, so it never needs more than 256 colours.

const bytes16 = (value: number) => [value & 0xff, value >> 8];

// Sub-blocks of at most 255 bytes, then an empty one.
const blocks = (data: number[]) => {
  const out: number[] = [];

  for (let i = 0; i < data.length; i += 255) {
    const part = data.slice(i, i + 255);
    out.push(part.length, ...part);
  }

  out.push(0);
  return out;
};

const lzw = (indices: Uint8Array, minSize: number) => {
  const clear = 1 << minSize;
  const end = clear + 1;
  let size = minSize + 1;
  let next = end + 1;
  let table = new Map<number, number>();
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;

  const emit = (code: number) => {
    buffer |= code << bits;
    bits += size;

    while (bits >= 8) {
      out.push(buffer & 0xff);
      buffer >>= 8;
      bits -= 8;
    }
  };

  emit(clear);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const key = (prefix << 8) | indices[i];
    const known = table.get(key);

    if (known !== undefined) {
      prefix = known;
      continue;
    }

    emit(prefix);

    if (next === 4096) {
      emit(clear);
      table = new Map();
      size = minSize + 1;
      next = end + 1;
    } else {
      if (next >= 1 << size) {
        size++;
      }

      table.set(key, next++);
    }

    prefix = indices[i];
  }

  emit(prefix);
  emit(end);

  if (bits > 0) {
    out.push(buffer & 0xff);
  }

  return out;
};

const image = (frame: Frame, scale: number) => {
  const colors = [...new Set(frame)];
  const index = new Map(colors.map((color, i) => [color, i]));
  const bits = Math.max(1, Math.ceil(Math.log2(colors.length)));
  const table = [...colors, ...new Array((1 << bits) - colors.length).fill(0)].flatMap((color) => [color >> 16, (color >> 8) & 0xff, color & 0xff]);
  const side = 16 * scale;
  const indices = new Uint8Array(side * side);

  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      indices[y * side + x] = index.get(frame[Math.floor(y / scale) * 16 + Math.floor(x / scale)])!;
    }
  }

  const minSize = Math.max(2, bits);
  return [0x2c, 0, 0, 0, 0, ...bytes16(side), ...bytes16(side), 0x80 | (bits - 1), ...table, minSize].concat(blocks(lzw(indices, minSize)));
};

export const encodeGif = (frames: Frame[], frameMs: number, scale: number) => {
  const side = 16 * scale;
  const delay = Math.max(2, Math.round(frameMs / 10));
  const data = [
    ...'GIF89a'.split('').map((char) => char.charCodeAt(0)),
    ...bytes16(side),
    ...bytes16(side),
    0,
    0,
    0,
    // Loops for good.
    ...[0x21, 0xff, 0x0b, ...'NETSCAPE2.0'.split('').map((char) => char.charCodeAt(0)), 3, 1, 0, 0, 0],
  ];

  for (const frame of frames) {
    data.push(0x21, 0xf9, 4, 0x04, ...bytes16(delay), 0, 0);
    // One by one, as a big frame has more bytes than a call takes arguments.
    image(frame, scale).forEach((byte) => data.push(byte));
  }

  data.push(0x3b);
  return new Uint8Array(data);
};