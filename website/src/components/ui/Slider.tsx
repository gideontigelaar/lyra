interface Props {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  text: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

// A row with a slider and its value. On phones the slider goes under its label, so it stays long enough to use.
export default function Slider({ label, min, max, step = 1, value, text, disabled, onChange }: Props) {
  return (
    <label className={`flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 transition-opacity ${disabled ? 'opacity-40' : ''}`}>
      <span className="flex-1 text-body sm:w-36 sm:flex-none">{label}</span>
      <span className="shrink-0 text-right text-subheadline text-muted tabular-nums sm:order-1 sm:w-14">{text}</span>
      <span className="relative flex h-6 w-full min-w-0 items-center sm:w-auto sm:flex-1">
        <span aria-hidden="true" className="absolute inset-x-0 h-1 overflow-hidden rounded-full bg-fill">
          {/* Ends under the middle of the handle, which is 1.5rem wide and stays within the slider. */}
          <span className="block h-full bg-accent" style={{ width: `calc(0.75rem + ${(value - min) / (max - min)} * (100% - 1.5rem))` }} />
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
          className="relative h-full w-full cursor-pointer appearance-none bg-transparent outline-none thumb:size-6 thumb:appearance-none thumb:rounded-full thumb:border-0 thumb:bg-white thumb:shadow-[0_1px_4px_rgb(0_0_0/0.35)] focus-visible:thumb:outline-2 focus-visible:thumb:outline-offset-2 focus-visible:thumb:outline-accent disabled:cursor-default"
        />
      </span>
    </label>
  );
}