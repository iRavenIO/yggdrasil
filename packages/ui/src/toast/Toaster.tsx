import { say } from '../say';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';
// The rules of the toasts. A build takes the library's own style element out (vite/index.js).
import 'sonner/dist/styles.css';
import { buttonClass } from '../button/Button';
import { focusRing, wrap } from '../classes';
import { cn } from '../cn';

export interface ToasterProps {
  labels?: { notifications?: string; close?: string };
}

/** The place of the toasts; the console has one. Alt+T moves the keyboard to them. */
export function Toaster({ labels }: ToasterProps) {
  return (
    <Sonner
      containerAriaLabel={labels?.notifications ?? say('Notifications')}
      closeButton
      // Stacked toasts take the height of the front one, which would cut a long text.
      expand
      offset="var(--space-4)"
      mobileOffset="var(--space-4)"
      icons={{ close: <X aria-hidden className="size-4" /> }}
      style={{ '--width': 'var(--width-toast)' } as CSSProperties}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: labels?.close ?? say('Close notification'),
        classNames: {
          toast: cn(
            'flex w-full items-start gap-3 rounded-row border border-border bg-surface-raised px-4 py-3 text-body text-text shadow-menu',
            focusRing,
          ),
          content: cn('grow', wrap),
          title: 'font-semibold',
          description: 'text-small text-text-muted',
          icon: 'shrink-0',
          actionButton: cn(buttonClass(), 'shrink-0'),
          closeButton: cn(
            'order-last inline-flex min-h-control min-w-control shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-quiet-hover',
            focusRing,
          ),
        },
      }}
    />
  );
}

export const toneIcons = {
  info: <Info aria-hidden className="size-5 text-info" />,
  success: <CircleCheck aria-hidden className="size-5 text-success" />,
  warning: <TriangleAlert aria-hidden className="size-5 text-warning" />,
  danger: <CircleAlert aria-hidden className="size-5 text-danger" />,
};
