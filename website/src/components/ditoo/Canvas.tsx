import { type PointerEvent, useRef } from 'react';
import { line } from '../../lib/paint';
import Matrix from './Matrix';

interface Props {
  pixels: readonly number[];
  ghost: readonly number[] | null;
  label: string;
  disabled: boolean;
  // Gives whether a stroke starts there.
  onPress: (cell: number) => boolean;
  // The LEDs a stroke went over since the last time.
  onStroke: (cells: number[]) => void;
}

const cellAt = (event: PointerEvent<HTMLCanvasElement>) => {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * 16);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * 16);
  return x >= 0 && x < 16 && y >= 0 && y < 16 ? y * 16 + x : null;
};

// The screen to draw on.
export default function Canvas({ disabled, onPress, onStroke, ...props }: Props) {
  // Where the stroke is, or null outside the screen.
  const stroke = useRef<{ at: number | null } | null>(null);

  return (
    <Matrix
      {...props}
      className={`mx-auto max-w-md touch-none select-none ${disabled ? '' : 'cursor-crosshair'}`}
      onPointerDown={(event) => {
        const cell = cellAt(event);

        if (cell !== null && !disabled && onPress(cell)) {
          event.currentTarget.setPointerCapture(event.pointerId);
          stroke.current = { at: cell };
          onStroke([cell]);
        }
      }}
      onPointerMove={(event) => {
        if (stroke.current) {
          const cell = cellAt(event);

          if (cell !== null) {
            onStroke(line(stroke.current.at ?? cell, cell));
          }

          stroke.current.at = cell;
        }
      }}
      onPointerUp={() => (stroke.current = null)}
      onPointerCancel={() => (stroke.current = null)}
    />
  );
}