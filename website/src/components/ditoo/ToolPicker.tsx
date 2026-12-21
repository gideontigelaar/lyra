import { EraserIcon, EyedropperIcon, type Icon, PaintBucketIcon, PencilSimpleIcon } from '@phosphor-icons/react';

export type Tool = 'pen' | 'eraser' | 'fill' | 'picker';

// With the keys other editors use for them.
export const TOOLS: { id: Tool; label: string; key: string; Icon: Icon }[] = [
  { id: 'pen', label: 'Pen', key: 'b', Icon: PencilSimpleIcon },
  { id: 'eraser', label: 'Eraser', key: 'e', Icon: EraserIcon },
  { id: 'fill', label: 'Fill', key: 'g', Icon: PaintBucketIcon },
  { id: 'picker', label: 'Pick a colour', key: 'i', Icon: EyedropperIcon },
];

interface Props {
  value: Tool;
  disabled: boolean;
  onChange: (tool: Tool) => void;
}

export default function ToolPicker({ value, disabled, onChange }: Props) {
  return (
    <div role="group" aria-label="Tool" className="flex flex-1 rounded-full bg-fill p-0.5">
      {TOOLS.map(({ id, label, key, Icon }) => (
        <button
          key={id}
          type="button"
          title={`${label} (${key.toUpperCase()})`}
          aria-label={label}
          aria-pressed={value === id}
          disabled={disabled}
          onClick={() => onChange(id)}
          className="flex flex-1 items-center justify-center rounded-full py-2 transition duration-200 ease-out disabled:opacity-40 aria-pressed:bg-surface aria-pressed:text-accent aria-pressed:shadow-sm dark:aria-pressed:bg-navy-700"
        >
          <Icon weight="fill" className="size-5" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}