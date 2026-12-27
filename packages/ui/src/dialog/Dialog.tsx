import { say } from '../say';
import { X } from 'lucide-react';
import { Dialog as Radix, Portal } from 'radix-ui';
import { FocusScope } from 'radix-ui/internal';
import { createContext, useContext, useRef, useState } from 'react';
import type { FormEvent, ReactElement, ReactNode } from 'react';
import { Button } from '../button/Button';
import { IconButton } from '../icon-button/IconButton';
import { wrap } from '../classes';
import { InCard } from '../card/in-card';
import { cn } from '../cn';
import { useReturnFocus } from './use-return-focus';

/**
 * The words of the question that is asked before typed text is thrown away by Escape, a press outside
 * or the close button. An application gives them once; without them such a dialog just stays open
 * for the first two, and the close button closes it.
 */
export const DialogWords = createContext<{ text: string; stay: string; leave: string } | undefined>(
  undefined,
);

export interface DialogProps {
  /** False: what is typed here is nothing to keep, such as a name typed to confirm. */
  keeps?: boolean;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** The buttons at the end. */
  footer?: ReactNode;
  trigger?: ReactElement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** False: no close button, and neither Escape nor a press outside closes it. */
  dismissible?: boolean;
  /** `cancel`: the foot then begins with a button of that name, which closes the dialog. */
  labels?: { close?: string; cancel?: string };
}

export interface ModalProps extends DialogProps {
  placement: 'middle' | 'start' | 'end';
}

const places = {
  middle: 'm-auto max-h-full w-(--width-dialog) rounded-dialog',
  start: 'me-auto h-full w-(--width-drawer) rounded-e-dialog',
  end: 'ms-auto h-full w-(--width-drawer) rounded-s-dialog',
};

/** On a phone every dialog stands at the bottom and fills the width, whatever its place is elsewhere. */
export const atTheBottom =
  'max-md:mx-0 max-md:mt-auto max-md:mb-0 max-md:h-fit max-md:max-h-full max-md:w-full max-md:rounded-none max-md:rounded-t-dialog';

/** What Dialog and Drawer share: Radix holds the focus inside and closes by Escape. */
export function Modal({
  title,
  description,
  children,
  footer,
  trigger,
  open,
  defaultOpen,
  onOpenChange,
  dismissible = true,
  labels,
  placement,
  keeps = true,
}: ModalProps) {
  const focus = useReturnFocus();
  const words = useContext(DialogWords);
  const typed = useRef(false);
  const [asking, setAsking] = useState(false);
  const holds = (event: { preventDefault: () => void }) => {
    if (!typed.current) return;
    event.preventDefault();
    setAsking(true);
  };
  const keep = (event: Event) => {
    if (!dismissible) event.preventDefault();
    else holds(event);
  };
  const note = (event: FormEvent) => {
    const field = event.target;
    if (keeps && !(field instanceof HTMLInputElement && field.type === 'search'))
      typed.current = true;
  };
  return (
    <Radix.Root
      {...(open !== undefined && { open })}
      {...(defaultOpen !== undefined && { defaultOpen })}
      {...(onOpenChange && { onOpenChange })}
    >
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay
          className={cn(
            'fixed inset-0 z-40 flex bg-scrim',
            'animate-appear',
            placement === 'middle' ? 'md:p-4 max-md:pt-6' : 'max-md:pt-6',
          )}
        >
          <Radix.Content
            {...focus}
            // A dialog that opens again has nothing typed in it.
            ref={(node) => {
              if (node) return;
              typed.current = false;
              setAsking(false);
            }}
            onInput={note}
            // A "Cancel" that the page owns, marked data-cancel, asks first like the other ways out.
            onClickCapture={(event) => {
              const target = event.target as Element;
              if (!words || !typed.current || !target.closest('[data-cancel]')) return;
              event.stopPropagation();
              holds(event);
            }}
            {...(description == null && { 'aria-describedby': undefined })}
            onEscapeKeyDown={keep}
            // Another dialog above this one, such as a notice, is not a way out of it.
            onInteractOutside={(event) => {
              const target = event.target;
              if (target instanceof Element && target.closest('[role="dialog"]'))
                event.preventDefault();
              else keep(event);
            }}
            className={cn(
              'flex max-w-full min-w-0 animate-rise flex-col gap-4 bg-surface-raised p-5 text-text shadow-dialog [--ground:var(--color-surface-raised)]',
              places[placement],
              atTheBottom,
            )}
          >
            <div className="flex min-w-0 shrink-0 items-start gap-3">
              <div className="flex min-w-0 grow flex-col gap-2">
                <Radix.Title className={cn('font-display text-dialog font-bold', wrap)}>
                  {title}
                </Radix.Title>
                {description != null && (
                  <Radix.Description className={cn('text-body text-text-muted', wrap)}>
                    {description}
                  </Radix.Description>
                )}
              </div>
              {dismissible && (
                <Radix.Close asChild>
                  <IconButton
                    onClick={(event) => {
                      if (words) holds(event);
                    }}
                    // Its middle stands on the middle of the title's first line.
                    className="my-[calc((var(--text-dialog--line-height)-var(--control-height))/2)] shrink-0"
                    label={labels?.close ?? say('Close')}
                    icon={<X aria-hidden className="size-4" />}
                  />
                </Radix.Close>
              )}
            </div>
            {/* The head and the foot stay; this scrolls. Its edge is the room of the focus rings. */}
            <div
              data-dialog="body"
              className="-mx-5 -my-1 flex min-h-0 grow flex-col gap-4 overflow-y-auto px-5 py-1 *:shrink-0 empty:hidden"
            >
              <InCard value={true}>{children}</InCard>
            </div>
            {asking && words && (
              <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2">
                <p className={cn('grow text-body', wrap)}>{words.text}</p>
                <Button onClick={() => setAsking(false)}>{words.stay}</Button>
                <Radix.Close asChild>
                  <Button variant="danger">{words.leave}</Button>
                </Radix.Close>
              </div>
            )}
            {(footer != null || labels?.cancel !== undefined) && (
              <div data-dialog="foot" className="flex shrink-0 flex-wrap justify-end gap-2">
                {labels?.cancel !== undefined && (
                  <Radix.Close asChild>
                    <Button data-cancel>{labels.cancel}</Button>
                  </Radix.Close>
                )}
                {footer}
              </div>
            )}
          </Radix.Content>
        </Radix.Overlay>
      </Radix.Portal>
    </Radix.Root>
  );
}

export function Dialog(props: DialogProps) {
  return <Modal {...props} placement="middle" />;
}

/**
 * A small thing that stays in reach over an open dialog, by pointer, by keyboard and for a screen
 * reader. It takes no focus by itself, and it is no layer of its own: Escape stays with the dialog
 * below.
 */
export function StaysAbove({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Portal.Root>
      {/* A scope of its own stops the dialog below from pulling the focus back. */}
      <FocusScope.Root asChild onMountAutoFocus={(event) => event.preventDefault()}>
        <div
          role="dialog"
          aria-label={label}
          // The dialog below takes the pointer away from all else; this gives it back.
          style={{ pointerEvents: 'auto' }}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex w-fit justify-center p-4"
        >
          {children}
        </div>
      </FocusScope.Root>
    </Portal.Root>
  );
}
