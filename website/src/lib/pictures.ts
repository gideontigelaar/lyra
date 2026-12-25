import { encodeImageAnimation, rgbaToRgb } from 'ditoo-pro-controller';
import { toHex } from './colors';
import { type Frame, MAX_FRAMES, fromRgb, toRgb } from './drawings';
import { encodeGif } from './gif';

export interface Picture {
  frames: Frame[];
  frameMs: number;
}

const FALLBACK_MS = 100;
// A Custom slot has room for 8 KB. With more, it plays on into the next slot.
const SLOT_BYTES = 8000;

const evenly = (frames: Frame[], count: number) => Array.from({ length: count }, (_, i) => frames[Math.floor((i * frames.length) / count)]);

// Keeps every nth frame of a long GIF, so the whole of it still plays in the same time.
const thin = (frames: Frame[], times: number[]): Picture => {
  const total = times.reduce((sum, time) => sum + time, 0);

  if (frames.length <= MAX_FRAMES) {
    return { frames, frameMs: Math.round(total / frames.length) };
  }

  return { frames: evenly(frames, MAX_FRAMES), frameMs: Math.round(total / MAX_FRAMES) };
};

// With as many frames as fit in a slot, in the same time.
export const encodeSlot = ({ frames, frameMs }: Picture) => {
  let count = frames.length;
  let animation: Uint8Array;

  do {
    const timeMs = Math.round((frameMs * frames.length) / count);
    animation = encodeImageAnimation(evenly(frames, count).map((frame) => ({ pixels: toRgb(frame), timeMs })));
  } while (animation.length > SLOT_BYTES && --count > 0);

  return { animation, count };
};

const scratch = (size: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas.getContext('2d', { willReadFrequently: true })!;
};

// Pixel art that was scaled up has one colour for each of the 256 LEDs. Nine points of each tell.
const isPixelArt = (source: CanvasImageSource, width: number, height: number) => {
  if (width !== height || width % 16 !== 0) {
    return false;
  }

  const context = scratch(48);
  context.imageSmoothingEnabled = false;
  context.drawImage(source, 0, 0, 48, 48);
  const colors = new Uint32Array(context.getImageData(0, 0, 48, 48).data.buffer);
  return colors.every((color, i) => color === colors[(Math.floor(i / 144) * 3 + 1) * 48 + Math.floor((i % 48) / 3) * 3 + 1]);
};

// Fits a picture in 16x16 on black. Pixel art stays sharp, anything else is smoothed.
const shrink = (context: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number): Frame => {
  const scale = Math.min(16 / width, 16 / height);
  const w = width * scale;
  const h = height * scale;
  context.imageSmoothingEnabled = !isPixelArt(source, width, height);
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#000';
  context.fillRect(0, 0, 16, 16);
  context.drawImage(source, (16 - w) / 2, (16 - h) / 2, w, h);
  return fromRgb(rgbaToRgb(context.getImageData(0, 0, 16, 16).data));
};

// An image or an animated GIF, and how many frames it had. A browser that can't decode those only gives the first, but none of them have Web Bluetooth.
export const readPicture = async (file: File): Promise<Picture & { total: number }> => {
  const context = scratch(16);

  if ('ImageDecoder' in window && (await ImageDecoder.isTypeSupported(file.type))) {
    const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    const frames: Frame[] = [];
    const times: number[] = [];

    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      frames.push(shrink(context, image, image.displayWidth, image.displayHeight));
      // GIFs often say 0 or 10 ms, which browsers play as 100 ms.
      times.push(image.duration && image.duration > 10000 ? Math.round(image.duration / 1000) : FALLBACK_MS);
      image.close();
    }

    decoder.close();
    return { ...thin(frames, times), total: count };
  }

  const bitmap = await createImageBitmap(file);
  return { frames: [shrink(context, bitmap, bitmap.width, bitmap.height)], frameMs: FALLBACK_MS, total: 1 };
};

const pngOf = async (frame: Frame, scale: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = 16 * scale;
  canvas.height = 16 * scale;
  const context = canvas.getContext('2d')!;
  frame.forEach((color, i) => {
    context.fillStyle = toHex(color);
    context.fillRect((i % 16) * scale, Math.floor(i / 16) * scale, scale, scale);
  });
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the PNG"))), 'image/png'));
};

// More frames make a GIF, one makes a PNG, which keeps pixels sharp where a JPEG blurs them.
export const exportPicture = async (name: string, { frames, frameMs }: Picture, scale: number) => {
  const animated = frames.length > 1;
  const blob = animated ? new Blob([encodeGif(frames, frameMs, scale)], { type: 'image/gif' }) : await pngOf(frames[0], scale);
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: `${name.replace(/[\\/:*?"<>|]/g, '') || 'drawing'}.${animated ? 'gif' : 'png'}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};