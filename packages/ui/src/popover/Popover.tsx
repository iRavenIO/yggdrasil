import { Popover as Radix } from 'radix-ui';
import { useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { floating, focusRing, wrap } from '../classes';
import { InCard } from '../card/in-card';
import { cn } from '../cn';
import { Dialog } from '../dialog/Dialog';

export interface PopoverProps {
  trigger: ReactElement;
  /** The name of the panel for a screen reader. */
  label: string;
  children: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** For a form of several fields: wider, and it scrolls within the window. */
  wide?: boolean;
  /** Which edge of the button it stands under. At the right of a page: the end. */
  align?: 'start' | 'end';
  /** On a phone it is a sheet at the bottom of the screen, with `label` as its title. For filters. */
  sheet?: boolean;
  labels?: { close?: string };
}

const onResize = (tell: () => void) => {
  window.addEventListener('resize', tell);
  return () => window.removeEventListener('resize', tell);
};
/** Whether this is a phone (tokens.css says where). */
export const isPhone = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--phone').trim() === '1';
export const usePhone = () => useSyncExternalStore(onResize, isPhone);

/** The column of the page that the button stands in: the panel does not leave it. */
function columnOf(button: Element | null) {
  const main = button?.closest('main');
  if (!main) return { collisionPadding: 16 };
  const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(main);
  const sides = Math.max(parseFloat(paddingInlineStart) || 0, parseFloat(paddingInlineEnd) || 0);
  const column = main.firstElementChild?.getBoundingClientRect();
  // A page narrower than its window leaves room beside the column.
  const beside = column
    ? Math.max(sides, main.getBoundingClientRect().right - column.right)
    : sides;
  return {
    collisionBoundary: main,
    collisionPadding: { top: 16, bottom: 16, left: sides, right: beside },
  };
}

export function Popover({
  trigger,
  label,
  children,
  defaultOpen,
  open,
  onOpenChange,
  wide = false,
  align = 'start',
  sheet = false,
  labels,
}: PopoverProps) {
  const phone = usePhone();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  if (sheet && phone)
    return (
      <Dialog
        title={label}
        trigger={trigger}
        {...(open !== undefined && { open })}
        {...(defaultOpen !== undefined && { defaultOpen })}
        {...(onOpenChange && { onOpenChange })}
        {...(labels?.close !== undefined && { labels: { close: labels.close } })}
      >
        {children}
      </Dialog>
    );
  return (
    <Radix.Root
      {...(open !== undefined && { open })}
      {...(defaultOpen !== undefined && { defaultOpen })}
      {...(onOpenChange && { onOpenChange })}
    >
      <Radix.Trigger ref={setButton} asChild>
        {trigger}
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align={align}
          {...columnOf(button)}
          aria-label={label}
          className={cn(
            floating,
            // The window less a margin; a panel in a narrow one is not wider.
            'max-w-(--radix-popover-content-available-width)! text-body p-4 [--ground:var(--color-surface-raised)]',
            wide
              ? 'max-h-(--radix-popover-content-available-height) w-(--width-dialog) overflow-y-auto'
              : 'w-(--width-popover)',
            wrap,
            focusRing,
          )}
        >
          <InCard value={true}>{children}</InCard>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
