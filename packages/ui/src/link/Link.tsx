import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { focusRing } from '../classes';
import { cn } from '../cn';

export interface LinkProps extends ComponentProps<'a'> {
  /** Gives the style to the child, for the link of a router. */
  asChild?: boolean;
  disabled?: boolean;
}

export function Link({ asChild, disabled, className, href, ...rest }: LinkProps) {
  const Element = asChild ? Slot.Root : 'a';
  return (
    <Element
      {...rest}
      {...(disabled ? { role: 'link', 'aria-disabled': true, tabIndex: 0 } : { href })}
      className={cn(
        'rounded-badge underline wrap-anywhere hyphens-manual',
        disabled
          ? 'cursor-not-allowed text-text-muted'
          : 'text-link decoration-line-control underline-offset-3 hover:decoration-current',
        focusRing,
        className,
      )}
    />
  );
}
