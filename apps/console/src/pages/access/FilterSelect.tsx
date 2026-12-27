import { Select } from '@iraven/odin-ui';
import type { SelectOption } from '@iraven/odin-ui';

/** A filter of a list in the shape of a chip. One that is set has the ground of what is chosen. */
export function FilterSelect({
  label,
  value,
  set,
  options,
  onChange,
}: {
  label: string;
  value: string;
  /** Whether it leaves something out. */
  set: boolean;
  options: SelectOption[];
  onChange: (value: string) => void;
}) {
  return (
    <div
      className={`max-w-full min-w-0 md:max-w-(--width-cell) [&_button]:w-auto [&_button]:max-w-full [&_button]:rounded-full [&_button]:px-4 [&_button]:text-body [&_button>span]:truncate ${
        set
          ? '[&_button]:bg-chosen [&_button]:font-semibold'
          : '[&_button]:border-border [&_button]:bg-transparent [&_button]:font-medium [&_button]:hover:border-line-control [&_button]:hover:bg-quiet-hover'
      }`}
    >
      <Select aria-label={label} value={value} onValueChange={onChange} options={options} />
    </div>
  );
}
