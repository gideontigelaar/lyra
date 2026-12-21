import { SLOT_COUNT } from 'ditoo-pro-controller';
import { useState } from 'react';
import type { Drawing } from '../../lib/drawings';
import { group } from '../../lib/ui';
import Dialog from '../ui/Dialog';
import PickRow from './PickRow';
import SendButton from './SendButton';

interface Props {
  open: boolean;
  name: string;
  frames: number;
  // The slot it's in already, if any.
  current: number | null;
  sent: number | null;
  drawings: Drawing[];
  onAdd: (slot: number) => void;
  onClose: () => void;
}

function Slots({ name, frames, current, sent, drawings, onAdd }: Omit<Props, 'open' | 'onClose'>) {
  const slots = Array.from({ length: SLOT_COUNT }, (_, slot) => drawings.find((drawing) => drawing.slot === slot));
  const [slot, setSlot] = useState(() => current ?? Math.max(0, slots.indexOf(undefined)));

  return (
    <>
      <p className="mb-4 text-subheadline text-muted">The Ditoo Pro keeps three drawings for its Custom screen, also when it's turned off.</p>
      <div className={`${group} mb-6 divide-y divide-line`}>
        {slots.map((drawing, index) => (
          <PickRow key={index} picked={slot === index} label={`Slot ${index + 1}`} note={drawing?.name} disabled={sent !== null} onPick={() => setSlot(index)} />
        ))}
      </div>
      <SendButton label={`${current === null ? 'Add' : current === slot ? 'Update' : 'Move'} ${name}`} frames={frames} sent={sent} onSend={() => onAdd(slot)} />
    </>
  );
}

export default function SlotDialog({ open, onClose, ...props }: Props) {
  return (
    <Dialog open={open} title="Add to Custom Screen" onClose={() => props.sent === null && onClose()}>
      <Slots {...props} />
    </Dialog>
  );
}