import { useId, type ReactNode } from 'react';
import { label as labelText, mutedText } from '../classes';
import { cn } from '../cn';
import { FieldContext } from './context';
import { FieldError } from './FieldError';

export interface FieldProps {
  label: string;
  help?: string | undefined;
  error?: string | undefined;
  /** It fills its box. Else it stops at the width of a field on a wide screen of the console. */
  wide?: boolean;
  /** One control of this package. */
  children: ReactNode;
}

export function Field({ label, help, error, wide = false, children }: FieldProps) {
  const id = useId();
  const describedBy = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div data-ui="field" className={cn('flex min-w-0 flex-col gap-1', wide && 'max-w-full')}>
      <label id={`${id}-label`} htmlFor={id} className={labelText}>
        {label}
      </label>
      <FieldContext.Provider
        value={{
          id,
          labelId: `${id}-label`,
          describedBy: describedBy || undefined,
          invalid: Boolean(error),
        }}
      >
        {children}
      </FieldContext.Provider>
      {help && (
        <p id={`${id}-help`} className={mutedText}>
          {help}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
