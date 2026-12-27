import { say } from '../say';
import { useMemo } from 'react';

import { focusRing, mutedText } from '../classes';
import { cn } from '../cn';
import { format, MAX_SHOWN, parseJson } from './format';

export interface JsonViewProps {
  /** A value, or a text that may be JSON. A text that is not is shown as it is. */
  value: unknown;
  labels?: { name?: string; cut?: string };
}

export function JsonView({ value, labels }: JsonViewProps) {
  const shown = useMemo(() => {
    if (typeof value !== 'string') return format(value);
    const parsed = parseJson(value);
    if (parsed) return format(parsed.value);
    return { text: value.slice(0, MAX_SHOWN), cut: value.length > MAX_SHOWN };
  }, [value]);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <pre
        role="group"
        aria-label={labels?.name ?? say('JSON')}
        tabIndex={0}
        dir="ltr"
        className={cn(
          'max-h-editor overflow-auto rounded-row bg-well p-3 text-start font-mono text-code whitespace-pre-wrap wrap-anywhere',
          focusRing,
        )}
      >
        {shown.text}
      </pre>
      {shown.cut && (
        <p className={mutedText}>{labels?.cut ?? say('Only the first part is shown.')}</p>
      )}
    </div>
  );
}
