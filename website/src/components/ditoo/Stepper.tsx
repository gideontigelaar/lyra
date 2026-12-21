import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';

interface Props {
  label: string;
  value: number;
  count: number;
  onChange: (value: number) => void;
}

const step = 'rounded-full px-2.5 py-1.5 transition-opacity hover:opacity-70';

// Goes round from the last back to the first. Counts from 1, where the Ditoo Pro counts from 0.
export default function Stepper({ label, value, count, onChange }: Props) {
  return (
    <span role="group" aria-label={label} className="inline-flex shrink-0 items-center rounded-full bg-fill">
      <button type="button" className={step} aria-label={`Previous ${label.toLowerCase()}`} onClick={() => onChange((value + count - 1) % count)}>
        <CaretLeftIcon weight="bold" className="size-4" aria-hidden="true" />
      </button>
      <span className="min-w-7 text-center text-subheadline font-semibold tabular-nums" aria-live="polite">
        {value + 1}
      </span>
      <button type="button" className={step} aria-label={`Next ${label.toLowerCase()}`} onClick={() => onChange((value + 1) % count)}>
        <CaretRightIcon weight="bold" className="size-4" aria-hidden="true" />
      </button>
    </span>
  );
}