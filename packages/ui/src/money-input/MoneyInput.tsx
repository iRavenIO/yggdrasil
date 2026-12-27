import { useId } from 'react';
import { errorText } from '../classes';
import { useControl } from '../field/context';
import { Input, type InputProps } from '../input/Input';
import { useTextValue } from '../use-text-value';
import { formatDollars, parseDollars, type MoneyError } from './money';

export interface MoneyInputProps extends Omit<
  InputProps,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  /** In credits. */
  value?: number | null;
  defaultValue?: number | null;
  /** credits is null when the field is empty (error null) or cannot be read (error set). */
  onValueChange?: (credits: number | null, error: MoneyError | null) => void;
  labels?: Partial<Record<MoneyError | 'currency' | 'credits', string>>;
}

const words: Record<MoneyError | 'currency' | 'credits', string> = {
  format: 'Write an amount with digits and a point, for example 12.50.',
  negative: 'The amount cannot be negative.',
  decimals: 'At most six decimals.',
  large: 'The amount is too large.',
  currency: '$',
  credits: 'credits',
};

export function MoneyInput({
  value,
  defaultValue = null,
  onValueChange,
  labels,
  ...rest
}: MoneyInputProps) {
  const [text, setText] = useTextValue(value, defaultValue, formatDollars);
  const { credits, error } = parseDollars(text);
  const word = { ...words, ...labels };
  const errorId = useId();
  const field = useControl(rest);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span aria-hidden className="text-body text-text-muted">
          {word.currency}
        </span>
        <Input
          inputMode="decimal"
          autoComplete="off"
          {...rest}
          type="text"
          value={text}
          title={credits === null ? undefined : `${credits} ${word.credits}`}
          aria-invalid={error ? true : field['aria-invalid']}
          aria-describedby={
            [rest['aria-describedby'], error && errorId].filter(Boolean).join(' ') || undefined
          }
          onChange={(event) => {
            const next = parseDollars(event.target.value);
            setText(event.target.value, next.credits);
            onValueChange?.(next.credits, next.error);
          }}
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className={errorText}>
          {word[error]}
        </p>
      )}
    </div>
  );
}
