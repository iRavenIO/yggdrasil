import { CircleAlert } from 'lucide-react';
import { errorText } from '../classes';
import { cn } from '../cn';

/** What is wrong with a control: a sign and the sentence, never red alone. */
export function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className={cn('flex items-start gap-1', errorText)}>
      <CircleAlert aria-hidden className="mt-(--space-half) size-3 shrink-0" />
      {children}
    </p>
  );
}
