import { say } from '../say';
import { useEffect, useRef } from 'react';
import type { FocusEvent, ReactNode } from 'react';
import { Button } from '../button/Button';
import { cn } from '../cn';
import { wrap } from '../classes';

export interface UnsavedBarProps {
  /** There is a change that is not saved. */
  show: boolean;
  onDiscard: () => void;
  onReview: () => void;
  /** A save is under way. */
  busy?: boolean | undefined;
  /** What else the member must know before saving, such as a change by somebody else. */
  children?: ReactNode;
  labels?: { title?: string; note?: string; discard?: string; review?: string };
}

/** Room between a focused field and the bar, in pixels. */
const GAP = 8;

/** The bar "Not saved": it stays at the bottom of the window while a change waits. */
export function UnsavedBar({ show, onDiscard, onReview, busy, children, labels }: UnsavedBarProps) {
  const title = labels?.title ?? say('Not saved');
  const note = labels?.note ?? say('Calls still use the old state.');
  /** Where the focus was before it came into the bar: it goes back there when the bar is gone. */
  const before = useRef<HTMLElement | null>(null);
  const discarded = useRef(false);

  const bar = useRef<HTMLElement>(null);

  // The bar lies over the page: the page is told its height, and a field that gets the focus
  // is moved clear of it.
  useEffect(() => {
    const element = bar.current;
    if (!show || !element) return;
    const root = document.documentElement.style;
    const measure = () => root.setProperty('--space-unsaved', `${element.offsetHeight}px`);
    measure();
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    sizes?.observe(element);
    const clear = (event: globalThis.FocusEvent) => {
      const field = event.target as Element;
      if (element.contains(field) || field.closest('[role="dialog"], [role="alertdialog"]')) return;
      // After the browser has done its own scrolling.
      requestAnimationFrame(() => {
        const under = field.getBoundingClientRect();
        const over = element.getBoundingClientRect();
        if (under.bottom > over.top && under.top < over.bottom) {
          window.scrollBy(0, under.bottom - over.top + GAP);
        }
      });
    };
    document.addEventListener('focusin', clear);
    return () => {
      document.removeEventListener('focusin', clear);
      sizes?.disconnect();
      root.removeProperty('--space-unsaved');
    };
  }, [show]);

  useEffect(() => {
    if (show || !discarded.current) return;
    discarded.current = false;
    if (before.current?.isConnected) before.current.focus();
  }, [show]);

  const entered = (event: FocusEvent<HTMLElement>) => {
    const from = event.relatedTarget as HTMLElement | null;
    if (from && !event.currentTarget.contains(from)) before.current = from;
  };

  return (
    <section
      ref={bar}
      {...(show && { 'aria-label': title })}
      onFocus={entered}
      // The page scrolls a focused field clear of the bar (tokens.css).
      {...(show && { 'data-unsaved': '' })}
      className={cn(
        show &&
          'sticky bottom-(--space-bottom-bar) z-20 flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface-raised p-3 shadow-menu md:bottom-4',
      )}
    >
      <div className={cn(show && 'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2')}>
        {/* The region is there before the words, so that the words are a change in it. */}
        <p role="status" className={cn('min-w-0 grow text-body', wrap, !show && 'sr-only')}>
          {show && (
            <>
              <strong className="font-semibold">{title}.</strong> {note}
            </>
          )}
        </p>
        {show && (
          <span className="ms-auto flex flex-wrap justify-end gap-2">
            <Button
              disabled={busy}
              onClick={() => {
                discarded.current = true;
                onDiscard();
              }}
            >
              {labels?.discard ?? say('Discard')}
            </Button>
            <Button variant="primary" loading={busy ?? false} onClick={onReview}>
              {labels?.review ?? say('Review and save')}
            </Button>
          </span>
        )}
      </div>
      {show && children != null && children !== false && (
        <div className={cn('text-body', wrap)}>{children}</div>
      )}
    </section>
  );
}
