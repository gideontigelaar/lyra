import { PlusIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { fromHex, toHex } from '../../lib/colors';

interface Props {
  label: string;
  colors: readonly number[];
  value: number;
  onChange: (color: number) => void;
  disabled?: boolean;
  // Goes up when the colour is picked from a drawing, which takes the preset if there is one.
  picks?: number;
}

// For the screens and text. Draw has its own, with more.
export const COLORS = [0xffffff, 0xffd9a0, 0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x0a84ff];

const swatch = 'size-7 shrink-0 rounded-full transition duration-200';
const ring = 'ring-2 ring-accent ring-offset-2 ring-offset-surface';

// Preset colours and one of your own. Yours sits in a rainbow ring, so once picked it still doesn't look like a preset.
export default function ColorPicker({ label, colors, value, onChange, disabled = false, picks = 0 }: Props) {
  const preset = colors.includes(value);
  const [own, setOwn] = useState<number | null>(preset ? null : value);
  // Your own colour can be the same as a preset, so it's kept apart which one you picked.
  const [custom, setCustom] = useState(!preset);

  // The colour also changes from outside, like when picking it from a drawing.
  useEffect(() => {
    if (!preset) {
      setOwn(value);
      setCustom(true);
    } else if (value !== own) {
      setCustom(false);
    }
  }, [value]);

  useEffect(() => {
    if (picks) {
      setCustom(!preset);
    }
  }, [picks]);

  // While disabled, the picked colour still stands out.
  const fade = (picked: boolean) => (!disabled ? '' : picked ? 'opacity-60' : 'opacity-25');

  const pickOwn = (color: number) => {
    setOwn(color);
    setCustom(true);
    onChange(color);
  };

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2.5">
      {colors.map((color) => {
        const picked = !custom && color === value;
        return (
          <button
            key={color}
            type="button"
            aria-label={toHex(color)}
            aria-pressed={picked}
            disabled={disabled}
            onClick={() => {
              setCustom(false);
              onChange(color);
            }}
            className={`${swatch} ${fade(picked)} ${picked ? ring : 'ring-1 ring-navy-950/15 ring-inset dark:ring-white/20'}`}
            style={{ background: toHex(color) }}
          />
        );
      })}
      <label title="Custom colour" className={`${swatch} relative flex bg-[conic-gradient(#ff3b30,#ffd60a,#34c759,#0a84ff,#bf5af2,#ff3b30)] p-[3px] ${fade(custom)} ${custom ? ring : ''}`}>
        <span className="flex flex-1 items-center justify-center rounded-full border-2 border-surface bg-surface" style={own === null ? undefined : { background: toHex(own) }}>
          {own === null && <PlusIcon weight="bold" className="size-3" aria-hidden="true" />}
        </span>
        <input
          type="color"
          aria-label="Custom colour"
          disabled={disabled}
          value={toHex(own ?? value)}
          // Opening it already picks it, also when you close it without changing the colour.
          onClick={() => pickOwn(own ?? value)}
          onChange={(event) => pickOwn(fromHex(event.target.value))}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </label>
    </div>
  );
}

// In a list. On phones the colours go under the label.
export function ColorRow(props: Omit<Props, 'colors'>) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5">
      <span className="text-body">{props.label}</span>
      <ColorPicker {...props} colors={COLORS} />
    </div>
  );
}