import { CheckIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { widePrimaryButton, wideSecondaryButton } from '../../lib/ui';

interface Props {
  label: string;
  frames: number;
  // How far it is from 0 to 1, or null when nothing is on its way.
  sent: number | null;
  disabled?: boolean;
  // In a form, so Enter presses it too.
  submit?: boolean;
  // Says it's sent when this gives true.
  onSend: () => unknown;
  onCancel?: () => void;
}

const SHOWN_MS = 2000;

// Shows how far it is and that it's done in the button itself, so nothing on the page moves. One frame doesn't need a count.
export default function SendButton({ label, frames, sent, disabled, submit = false, onSend, onCancel }: Props) {
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  const text = sent !== null ? (frames > 1 ? `Frame ${Math.min(frames, Math.floor(sent * frames) + 1)} of ${frames}` : 'Sending…') : done ? 'Sent' : label;

  useEffect(() => () => clearTimeout(timer.current), []);

  const send = async () => {
    setDone(false);

    if ((await onSend()) === true) {
      setDone(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDone(false), SHOWN_MS);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 gap-2">
      <button
        type={submit ? 'submit' : 'button'}
        className={`${widePrimaryButton} relative min-w-0 overflow-hidden whitespace-nowrap tabular-nums ${sent === null ? '' : 'pointer-events-none'}`}
        disabled={disabled}
        aria-busy={sent !== null}
        onClick={() => sent === null && send()}
      >
        {sent !== null && <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${sent * 100}%` }} />}
        {sent === null && done && <CheckIcon weight="bold" className="size-5" aria-hidden="true" />}
        <span className="relative">{text}</span>
      </button>
      {sent !== null && frames > 1 && onCancel && (
        <button type="button" className={`${wideSecondaryButton} max-w-fit`} onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );
}