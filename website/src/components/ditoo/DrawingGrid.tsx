import type { Drawing } from '../../lib/drawings';
import { card, placeholder, pressable } from '../../lib/ui';
import Matrix from './Matrix';

interface Props {
  drawings: Drawing[];
  // The one that's open, if any.
  current: number | null;
  disabled: boolean;
  onPick: (drawing: Drawing) => void;
}

const kind = ({ frames, slot }: Drawing) => (slot !== null ? `Custom slot ${slot + 1}` : frames.length > 1 ? 'Animation' : 'Image');

export default function DrawingGrid({ drawings, current, disabled, onPick }: Props) {
  if (!drawings.length) {
    return <p className={placeholder}>No drawings yet. Save one to keep it here.</p>;
  }

  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
      {drawings.map((drawing) => (
        <button
          key={drawing.id}
          type="button"
          aria-pressed={drawing.id === current}
          disabled={disabled}
          className={`${card} ${pressable} min-w-0 p-2 text-left ring-accent disabled:pointer-events-none disabled:opacity-40 aria-pressed:ring-2`}
          onClick={() => onPick(drawing)}
        >
          <Matrix pixels={drawing.frames[0]} plain label="" aria-hidden="true" />
          <span className="mt-2 block truncate px-0.5 text-footnote font-semibold">{drawing.name}</span>
          <span className="block truncate px-0.5 text-footnote text-muted">{kind(drawing)}</span>
        </button>
      ))}
    </div>
  );
}