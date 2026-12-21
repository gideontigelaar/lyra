import { type CanvasHTMLAttributes, useEffect, useRef } from 'react';
import { toHex } from '../../lib/colors';

interface Props extends CanvasHTMLAttributes<HTMLCanvasElement> {
  pixels: readonly number[];
  // Shown faintly where pixels are off, like the frame before while drawing.
  ghost?: readonly number[] | null;
  // Small pictures leave out the space between the LEDs.
  plain?: boolean;
  label: string;
}

const CELL = 22;
const GAP = 4;
const SIZE = 16 * CELL + 17 * GAP;
const BLACK = '#0d0d0d';
const OFF = '#232323';

// The Ditoo Pro's screen, drawn on a canvas so 256 LEDs don't each need an element. The class goes on the black around it.
export default function Matrix({ pixels, ghost, plain = false, label, className = '', ...props }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');

    if (!context) {
      return;
    }

    if (plain) {
      const image = context.createImageData(16, 16);
      pixels.forEach((color, i) => image.data.set([color >> 16, (color >> 8) & 0xff, color & 0xff, color ? 255 : 0], i * 4));
      context.putImageData(image, 0, 0);
      return;
    }

    context.fillStyle = BLACK;
    context.fillRect(0, 0, SIZE, SIZE);

    pixels.forEach((color, i) => {
      const faint = !color && ghost?.[i];
      context.globalAlpha = faint ? 0.3 : 1;
      context.fillStyle = color ? toHex(color) : faint ? toHex(faint) : OFF;
      context.beginPath();
      context.roundRect(GAP + (i % 16) * (CELL + GAP), GAP + Math.floor(i / 16) * (CELL + GAP), CELL, CELL, 4);
      context.fill();
    });

    context.globalAlpha = 1;
  }, [pixels, ghost, plain]);

  return (
    <span className={`block bg-[#0d0d0d] ${plain ? 'rounded-md p-0.5' : 'rounded-2xl p-2'} ${className}`}>
      <canvas
        ref={canvas}
        width={plain ? 16 : SIZE}
        height={plain ? 16 : SIZE}
        role="img"
        aria-label={label}
        className={`block aspect-square w-full ${plain ? '[image-rendering:pixelated]' : ''}`}
        {...props}
      />
    </span>
  );
}