import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { pressable, row } from '../../lib/ui';

interface Props {
  picked: boolean;
  label: string;
  note?: string;
  icon?: ReactNode;
  // A control of its own at the end. The rest of the row picks it.
  trailing?: ReactNode;
  disabled?: boolean;
  onPick: () => void;
}

// One of a few choices in a dialog.
export default function PickRow({ picked, label, note, icon, trailing, disabled, onPick }: Props) {
  return (
    <div className={`${row} ${pressable} relative has-[button:focus-visible]:bg-fill/60`}>
      <button type="button" aria-pressed={picked} className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none before:absolute before:inset-0" disabled={disabled} onClick={onPick}>
        {picked ? <CheckCircleIcon weight="fill" className="size-6 shrink-0 text-accent" aria-hidden="true" /> : <CircleIcon className="size-6 shrink-0 text-muted/60" aria-hidden="true" />}
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block text-body">{label}</span>
          {note && <span className="block truncate text-footnote text-muted">{note}</span>}
        </span>
      </button>
      {trailing && <span className="relative shrink-0">{trailing}</span>}
    </div>
  );
}