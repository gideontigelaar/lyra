import { CaretDownIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { group, pressable, row, rowButton } from '../../lib/ui';

interface Props {
  disabled?: boolean;
  onBlank: () => void;
  onText: () => void;
}

// Opens under its button, or above it without room below.
export default function NewMenu({ disabled, onBlank, onText }: Props) {
  const id = useId();
  const item = (label: string, onClick: () => void) => (
    <button type="button" popoverTarget={id} popoverTargetAction="hide" className={`${row} ${pressable} text-body`} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <>
      <button type="button" title="New drawing" popoverTarget={id} className={`${rowButton} inline-flex items-center gap-1`} disabled={disabled}>
        New
        <CaretDownIcon weight="bold" className="size-3" aria-hidden="true" />
      </button>
      <div
        id={id}
        popover="auto"
        className={`${group} inset-auto m-0 my-1 w-52 divide-y divide-line shadow-lg shadow-navy-950/10 [position-area:bottom_span-left] [position-try-fallbacks:flip-block]`}
      >
        {item('Blank Canvas', onBlank)}
        {item('Text…', onText)}
      </div>
    </>
  );
}