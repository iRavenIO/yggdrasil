import { say } from '../say';
import { Lock } from 'lucide-react';
import { useContext, useState } from 'react';
import { Button } from '../button/Button';
import { wrap } from '../classes';
import { FieldContext, useControl } from '../field/context';
import { Input } from '../input/Input';

export interface SecretInputProps {
  /** Whether a value is saved. The value itself is never given to this component. */
  saved?: boolean;
  /** What the member types now; empty when nothing is to be saved. */
  onValueChange?: (draft: string) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: { saved?: string; replace?: string; keep?: string };
}

// Only the named props reach the DOM, and the input is uncontrolled: React copies the value of a
// controlled input into an attribute, where it can be read from the page.
export function SecretInput({
  saved = false,
  onValueChange,
  disabled = false,
  labels,
  ...rest
}: SecretInputProps) {
  const [replacing, setReplacing] = useState(false);
  const field = useControl(rest);
  const labelId = useContext(FieldContext)?.labelId;
  if (saved && !replacing) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span className="flex min-w-0 items-center gap-2 text-body text-text-muted">
          <Lock aria-hidden className="size-4 shrink-0 text-text-3" />
          <span className={wrap}>{labels?.saved ?? say('A value is saved')}</span>
        </span>
        <Button
          id={field.id}
          // The field's label would else be the button's whole name.
          aria-labelledby={labelId && `${labelId} ${field.id}-replace`}
          aria-describedby={field['aria-describedby']}
          disabled={disabled}
          onClick={() => setReplacing(true)}
        >
          <span id={`${field.id}-replace`}>{labels?.replace ?? say('Replace')}</span>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Input
        {...field}
        aria-label={rest['aria-label']}
        type="password"
        autoComplete="new-password"
        autoFocus={replacing}
        disabled={disabled}
        onChange={(event) => onValueChange?.(event.target.value)}
        className="flex-1"
      />
      {saved && (
        <Button
          variant="quiet"
          disabled={disabled}
          onClick={() => {
            setReplacing(false);
            onValueChange?.('');
          }}
        >
          {labels?.keep ?? say('Keep the saved value')}
        </Button>
      )}
    </div>
  );
}
