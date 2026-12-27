import { Input, type InputProps } from '../input/Input';
import { useTextValue } from '../use-text-value';

export interface NumberInputProps extends Omit<
  InputProps,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  value?: number | null;
  defaultValue?: number | null;
  /** null while the field is empty or does not hold a number. */
  onValueChange?: (value: number | null) => void;
}

export function NumberInput({
  value,
  defaultValue = null,
  onValueChange,
  ...rest
}: NumberInputProps) {
  const [text, setText] = useTextValue(value, defaultValue, String);
  return (
    <Input
      inputMode="decimal"
      {...rest}
      type="number"
      value={text}
      onChange={(event) => {
        const raw = event.target.value;
        const parsed = raw === '' ? null : Number(raw);
        const next = parsed !== null && Number.isFinite(parsed) ? parsed : null;
        setText(raw, next);
        onValueChange?.(next);
      }}
    />
  );
}
