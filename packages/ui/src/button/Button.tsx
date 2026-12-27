import { say } from '../say';
import { Loader2 } from 'lucide-react';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { focusRing, wrap } from '../classes';
import { cn } from '../cn';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  /** Shows a spinner and refuses presses; the button keeps the focus. */
  loading?: boolean;
  icon?: ReactNode;
  labels?: { loading?: string };
}

// The main one is solid: one in a view (test/one-main.ts finds a second). The usual one has a line
// and no ground of its own, "quiet" has neither and stands beside others or on an icon alone.
// The usual one and a danger have one shape, and on a raised surface a line that is seen there.
const line = 'border-(--line-button,var(--color-border)) bg-transparent';

const variants: Record<ButtonVariant, string> = {
  primary:
    'border-primary bg-primary text-primary-text hover:border-primary-hover hover:bg-primary-hover active:bg-primary-pressed',
  secondary: `${line} text-text hover:bg-quiet-hover active:bg-quiet-pressed`,
  quiet:
    'border-transparent bg-transparent text-text hover:bg-quiet-hover active:bg-quiet-pressed disabled:bg-transparent!',
  danger: `${line} text-danger hover:border-danger hover:bg-danger-subtle active:bg-quiet-pressed`,
};

// What cannot be pressed has one look, whatever it is else: no accent, no danger, no line.
const offButton =
  'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-quiet disabled:text-text-3';

/** The shape alone: what looks like a field or a chip takes its own colours. */
export const buttonShape = cn(
  'inline-flex max-w-full min-h-control cursor-pointer items-center justify-center gap-2 rounded-full border py-1 text-body',
  'transition-colors duration-fast motion-safe:active:scale-97 aria-disabled:cursor-progress',
  offButton,
  focusRing,
);

/** The look of a button, for a link of a router that is drawn as one. */
export const buttonClass = (variant: ButtonVariant = 'secondary') =>
  cn(buttonShape, 'px-4 font-semibold', variants[variant]);

export function Button({
  variant = 'secondary',
  loading = false,
  icon,
  labels,
  className,
  children,
  onClick,
  type = 'button',
  ...rest
}: ButtonProps) {
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    // Enter and Space arrive here too. Preventing the default also stops a form from being sent.
    if (loading) event.preventDefault();
    else onClick?.(event);
  };
  return (
    <button
      {...rest}
      data-ui="button"
      data-main={variant === 'primary' ? '' : undefined}
      type={type}
      onClick={press}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      className={cn(
        buttonShape,
        'font-semibold',
        children == null ? 'min-w-control px-1' : 'px-4',
        variants[variant],
        className,
      )}
    >
      {loading ? <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" /> : icon}
      {children != null && <span className={wrap}>{children}</span>}
      {loading && <span className="sr-only">{labels?.loading ?? say('Loading')}</span>}
    </button>
  );
}
