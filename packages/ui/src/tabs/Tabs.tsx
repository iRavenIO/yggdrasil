import { say } from '../say';
import { Tabs as Radix } from 'radix-ui';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { chosen, focusRing, mutedText, off, wrap } from '../classes';
import { cn } from '../cn';
import { useControllable } from '../use-controllable';

export interface Tab {
  id: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  tabs: Tab[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  labels?: { list?: string; empty?: string };
  /** Controls of the same page, in the row of the tabs. Where there is little room it is moved sideways. */
  beside?: ReactNode;
}

/** The frame of tabs and of a choice between ways to look. */
export const tabList =
  'flex w-fit max-w-full min-w-0 overflow-x-auto md:gap-1 rounded-(--radius-tabs) border border-border bg-card p-1';

/** In a row of chips and buttons the frame is as high as they are. */
const asHighAsChips = 'shrink-0 p-px! [--tab-height:calc(var(--control-height)-var(--space-1))]';

/** One of them, for the link of a router too. */
export const tabClass = (current: boolean) =>
  cn(
    'inline-flex min-h-(--tab-height) shrink-0 cursor-pointer items-center justify-center rounded-full px-2 text-small md:px-3 transition-colors duration-fast',
    current ? chosen : 'font-medium text-text-muted hover:bg-quiet-hover hover:text-text',
    off,
    focusRing,
  );

/** For a row of tabs, or of links that look like tabs: gives the ref of the row. */
export function useChosenInView(at: string) {
  const row = useRef<HTMLDivElement>(null);
  // Where the row is moved sideways, the chosen one is brought in, with a little of the one before it.
  useLayoutEffect(() => {
    const box = row.current;
    const one = box?.querySelector<HTMLElement>('[data-state=active], [aria-current=page]');
    if (!box || !one || box.scrollWidth <= box.clientWidth) return;
    const by = one.getBoundingClientRect();
    const room = box.getBoundingClientRect();
    if (by.left < room.left) box.scrollLeft += by.left - room.left - 16;
    else if (by.right > room.right) box.scrollLeft += by.right - room.right + 16;
  }, [at]);
  return row;
}

export function Tabs({ tabs, value, defaultValue, onValueChange, labels, beside }: TabsProps) {
  const [at, setAt] = useControllable(value, defaultValue ?? tabs[0]?.id ?? '', onValueChange);
  const row = useChosenInView(at);
  if (tabs.length === 0)
    return <p className={mutedText}>{labels?.empty ?? say('Nothing to show')}</p>;
  const list = (
    <Radix.List
      ref={row}
      aria-label={labels?.list ?? say('Sections')}
      loop
      className={cn(tabList, beside != null && asHighAsChips)}
    >
      {tabs.map((tab) => (
        <Radix.Trigger
          key={tab.id}
          value={tab.id}
          disabled={tab.disabled ?? false}
          className={tabClass(tab.id === at)}
        >
          <span className={wrap}>{tab.label}</span>
        </Radix.Trigger>
      ))}
    </Radix.List>
  );
  return (
    <Radix.Root
      value={at}
      onValueChange={setAt}
      className={cn('flex min-w-0 flex-col', beside == null ? 'gap-3' : 'gap-4')}
    >
      {beside == null ? (
        list
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          {list}
          <div className="min-w-0 grow">{beside}</div>
        </div>
      )}
      {tabs.map((tab) => (
        <Radix.Content key={tab.id} value={tab.id} className={cn('rounded-badge', focusRing)}>
          {tab.content}
        </Radix.Content>
      ))}
    </Radix.Root>
  );
}
