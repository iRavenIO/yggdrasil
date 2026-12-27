import { Tooltip as Radix } from 'radix-ui';
import { useState, type ReactElement, type ReactNode } from 'react';
import { floating, wrap } from '../classes';
import { cn } from '../cn';

export interface TooltipProps {
  content: ReactNode;
  /** An element that can take the focus. */
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  defaultOpen?: boolean;
  /** Asked before it opens. */
  when?: () => boolean;
}

/** A hint on hover and focus. What the member must know does not go here. */
export function Tooltip({
  content,
  children,
  side = 'top',
  defaultOpen = false,
  when,
}: TooltipProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Radix.Provider delayDuration={300}>
      <Radix.Root open={open} onOpenChange={(next) => setOpen(next && (when?.() ?? true))}>
        <Radix.Trigger asChild>{children}</Radix.Trigger>
        <Radix.Portal>
          <Radix.Content
            side={side}
            sideOffset={4}
            className={cn(floating, 'max-w-(--width-popover) px-3 py-1 text-small', wrap)}
          >
            {content}
          </Radix.Content>
        </Radix.Portal>
      </Radix.Root>
    </Radix.Provider>
  );
}
