import { useState } from 'react';
import { failure } from '../../lib/load';
import { type Picture, exportPicture } from '../../lib/pictures';
import { showError, showNotice } from '../../lib/toast';
import { group, inlineSelect, widePrimaryButton } from '../../lib/ui';
import Dialog from '../ui/Dialog';
import { Row } from '../ui/List';
import Segmented from '../ui/Segmented';
import Matrix from './Matrix';
import PickRow from './PickRow';

interface Props {
  open: boolean;
  name: string;
  picture: Picture;
  // The selected frame, picked to begin with when exporting just one.
  current: number;
  onClose: () => void;
}

const SIZES = { small: '16\u00a0×\u00a016', large: '256\u00a0×\u00a0256' };

function Options({ name, picture, current, onClose }: Omit<Props, 'open'>) {
  const { frames } = picture;
  const [whole, setWhole] = useState(frames.length > 1);
  const [frame, setFrame] = useState(current);
  const [size, setSize] = useState<keyof typeof SIZES>('large');
  const thumb = (index: number) => <Matrix pixels={frames[index]} plain label="" aria-hidden="true" className="w-9 shrink-0" />;

  const save = async () => {
    const exported = whole || frames.length === 1 ? name : `${name} ${frame + 1}`;

    try {
      await exportPicture(exported, whole ? picture : { ...picture, frames: [frames[frame]] }, size === 'large' ? 16 : 1);
      showNotice(`Exported ${exported}`);
      onClose();
    } catch (e) {
      showError(failure(e));
    }
  };

  return (
    <>
      {frames.length > 1 && (
        <div className={`${group} mb-4 divide-y divide-line`}>
          <PickRow picked={whole} label="Animation" note={`GIF with all ${frames.length} frames`} icon={thumb(0)} onPick={() => setWhole(true)} />
          <PickRow
            picked={!whole}
            label="One Frame"
            note="PNG"
            icon={thumb(frame)}
            onPick={() => setWhole(false)}
            trailing={
              <select
                aria-label="Frame"
                className={inlineSelect}
                value={frame}
                onChange={(event) => {
                  setFrame(Number(event.target.value));
                  setWhole(false);
                }}
              >
                {frames.map((_, index) => (
                  <option key={index} value={index}>
                    Frame {index + 1}
                  </option>
                ))}
              </select>
            }
          />
        </div>
      )}
      <div className={group}>
        <Row label="Size" trailing={<Segmented compact label="Size" options={['small', 'large'] as const} value={size} onChange={setSize} text={(value) => SIZES[value]} />} />
      </div>
      <button type="button" className={`${widePrimaryButton} mt-6`} onClick={save}>
        Export {whole ? 'GIF' : 'PNG'}
      </button>
    </>
  );
}

export default function ExportDialog({ open, onClose, ...props }: Props) {
  return (
    <Dialog open={open} title={`Export ${props.name}`} onClose={onClose}>
      <Options {...props} onClose={onClose} />
    </Dialog>
  );
}