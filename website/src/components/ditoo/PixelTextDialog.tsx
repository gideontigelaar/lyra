import { type SubmitEvent, useId, useState } from 'react';
import { input, label, primaryButton, secondaryButton } from '../../lib/ui';
import Dialog from '../ui/Dialog';
import ColorPicker from './ColorPicker';

interface Props {
  open: boolean;
  colors: readonly number[];
  // To begin with.
  color: number;
  onCreate: (text: string, color: number) => void;
  onClose: () => void;
}

// With more, the letters would jump too far from one frame to the next. Text the Ditoo Pro scrolls itself can be longer.
const MAX_LENGTH = 25;

function Form({ colors, color: initial, onCreate, onClose }: Omit<Props, 'open'>) {
  const id = useId();
  const [text, setText] = useState('');
  const [color, setColor] = useState(initial);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onCreate(text.trim(), color);
  };

  return (
    <form onSubmit={submit}>
      <label htmlFor={id} className={label}>
        Text
      </label>
      <input id={id} className={input} value={text} maxLength={MAX_LENGTH} required autoFocus onChange={(event) => setText(event.target.value)} />
      <div className="mt-4">
        <span className={label}>Colour</span>
        <ColorPicker label="Colour" colors={colors} value={color} onChange={setColor} />
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className={primaryButton} disabled={!text.trim()}>
          Create
        </button>
      </div>
    </form>
  );
}

export default function PixelTextDialog({ open, onClose, ...props }: Props) {
  return (
    <Dialog open={open} title="New Drawing from Text" variant="prompt" onClose={onClose}>
      <Form {...props} onClose={onClose} />
    </Dialog>
  );
}