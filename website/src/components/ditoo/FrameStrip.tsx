import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, type UniqueIdentifier, closestCenter, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { PlusIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import type { Frame } from '../../lib/drawings';
import Matrix from './Matrix';

interface Props {
  frames: Frame[];
  current: number;
  disabled: boolean;
  // Why there can't be another one, when there can't.
  full?: string;
  onPick: (index: number) => void;
  onAdd: () => void;
  onMove: (from: number, to: number) => void;
}

// A frame and the space after it, w-16 and gap-2.
const STEP = 72;

const indexOf = (id: UniqueIdentifier) => Number(String(id).replace('frame-', ''));

interface ThumbProps {
  frame: Frame;
  index: number;
  count: number;
  current: boolean;
  disabled: boolean;
  // Where a line shows that the dragged frame will go.
  marker: 'before' | 'after' | null;
  onPick: () => void;
}

function Thumb({ frame, index, count, current, disabled, marker, onPick }: ThumbProps) {
  const id = `frame-${index}`;
  const drag = useDraggable({ id, disabled });
  const drop = useDroppable({ id, disabled });
  // Stays between the first and last frame, so dragging it to an edge never makes the strip longer.
  const x = drag.transform && Math.min(Math.max(drag.transform.x, -index * STEP), (count - 1 - index) * STEP);

  return (
    <button
      ref={(element) => {
        drag.setNodeRef(element);
        drop.setNodeRef(element);
      }}
      {...drag.attributes}
      {...drag.listeners}
      type="button"
      aria-label={`Frame ${index + 1}`}
      aria-pressed={current}
      disabled={disabled}
      onClick={onPick}
      className={`relative w-16 shrink-0 rounded-md ring-1 ring-line transition-[opacity,box-shadow] duration-200 disabled:transition-none aria-pressed:ring-3 aria-pressed:ring-accent aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface disabled:not-aria-pressed:opacity-40 ${drag.isDragging ? 'z-10 opacity-80 shadow-lg' : ''}`}
      style={x === null ? undefined : { transform: `translateX(${x}px)` }}
    >
      <Matrix pixels={frame} plain label="" aria-hidden="true" />
      {marker && <span aria-hidden="true" className={`absolute inset-y-0 w-0.5 rounded-full bg-accent ${marker === 'before' ? '-left-[5px]' : '-right-[5px]'}`} />}
    </button>
  );
}

// Frames in order. Drag one to move it: a mouse straight away, a finger after holding it a moment, so swiping still scrolls the strip.
export default function FrameStrip({ frames, current, disabled, full, onPick, onAdd, onMove }: Props) {
  const [moving, setMoving] = useState<{ from: number; to: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );

  // Keeps the current frame in view, with a bit of its neighbours. scrollIntoView can also scroll the page, which jumps while playing.
  useEffect(() => {
    const box = strip.current;

    if (box) {
      const left = current * STEP;
      box.scrollLeft = Math.max(left + 2 * STEP - box.clientWidth, Math.min(box.scrollLeft, left - STEP / 2));
    }
  }, [current, frames.length]);

  const marker = (index: number) => {
    if (!moving || moving.to !== index || moving.to === moving.from) {
      return null;
    }

    return moving.to < moving.from ? 'before' : 'after';
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={({ active }) => setMoving({ from: indexOf(active.id), to: indexOf(active.id) })}
      onDragOver={({ active, over }) => setMoving({ from: indexOf(active.id), to: indexOf((over ?? active).id) })}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) {
          onMove(indexOf(active.id), indexOf(over.id));
        }

        setMoving(null);
      }}
      onDragCancel={() => setMoving(null)}
    >
      <div ref={strip} className="-m-1.5 flex gap-2 overflow-x-auto p-1.5">
        {frames.map((frame, index) => (
          <Thumb key={index} frame={frame} index={index} count={frames.length} current={index === current} disabled={disabled} marker={marker(index)} onPick={() => onPick(index)} />
        ))}
        <button
          type="button"
          aria-label="New frame"
          title={full}
          disabled={disabled || full !== undefined}
          onClick={onAdd}
          className="flex w-16 shrink-0 items-center justify-center rounded-md border-[1.5px] border-dashed border-muted/50 text-muted transition-colors hover:bg-fill/60 disabled:opacity-40"
        >
          <PlusIcon weight="bold" className="size-5" aria-hidden="true" />
        </button>
      </div>
    </DndContext>
  );
}