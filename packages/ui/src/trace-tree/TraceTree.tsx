import { say } from '../say';
import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { focusRing, mutedText } from '../classes';
import { cn } from '../cn';
import { Part } from '../section/Part';
import { State } from '../state/State';
import { above, rows, bars } from './nodes';
import type { SpanNode } from './nodes';
import { useWindow } from './use-window';

export interface TraceTreeProps {
  root: SpanNode[];
  selected?: string;
  onSelect: (span: string) => void;
  /** How a time and a cost are written. */
  duration?: (ms: number) => string;
  cost?: (credits: number) => string;
  labels?: {
    tree?: string;
    failed?: string;
    empty?: string;
    kind?: (kind: string) => string;
    after?: (start: string) => string;
    /** "16 of 51 steps". */
    part?: (shown: number, all: number) => string;
    showAll?: string;
    showFewer?: string;
  };
}

const INDENT_STOPS = 12;
/** So many rows the frame shows (--height-steps). */
const SHOWN = 16;
/** So many rows at once would make the page slow: those are read in the frame. */
const MOST_AT_ONCE = 500;

export function TraceTree({
  root,
  selected,
  onSelect,
  duration = (ms) => `${ms} ms`,
  cost = String,
  labels,
}: TraceTreeProps) {
  const [whole, setWhole] = useState(false);
  // Branches the person opened or closed; the others follow the rule: closed below depth 2.
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(new Map());
  const isOpen = (node: SpanNode, depth: number) => chosen.get(node.span) ?? depth < 1;
  const list = useMemo(
    () => rows(root, (node, depth) => chosen.get(node.span) ?? depth < 1),
    [root, chosen],
  );
  // One time axis for all spans, also those in closed branches.
  const place = useMemo(() => {
    const all: SpanNode[] = [];
    const take = (node: SpanNode) => {
      all.push(node);
      node.children.forEach(take);
    };
    root.forEach(take);
    return new Map(bars(all).map((one) => [one.node.span, one]));
  }, [root]);
  const set = (span: string, open: boolean) => setChosen((now) => new Map(now).set(span, open));
  const [active, setActive] = useState<string | undefined>(selected);
  const found = list.findIndex((row) => row.node.span === active);
  const current = Math.max(0, found);
  const { ref, onScroll, first, last, before, after, reveal } = useWindow(list.length, whole);
  const element = useRef<HTMLDivElement | null>(null);
  const focusNext = useRef(false);

  // A span chosen elsewhere is brought into view, with its branches opened.
  const followed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (selected === undefined || followed.current === selected) return;
    followed.current = selected;
    setActive(selected);
    const parents = above(root, selected);
    if (parents.length) {
      setChosen((now) => {
        const next = new Map(now);
        for (const span of parents) next.set(span, true);
        return next;
      });
    }
  }, [root, selected]);
  useEffect(() => reveal(found), [found, reveal]);

  useEffect(() => {
    if (!focusNext.current) return;
    const item = element.current?.querySelector<HTMLElement>('[tabindex="0"]');
    if (!item) return;
    focusNext.current = false;
    item.focus();
  });

  const move = (index: number) => {
    const to = Math.max(0, Math.min(list.length - 1, index));
    const row = list[to];
    // At an end there is nowhere to go, and nothing to focus later.
    if (!row || to === current) return;
    focusNext.current = true;
    setActive(row.node.span);
    reveal(to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const row = list[current];
    if (!row) return;
    const rtl = !!event.currentTarget.closest('[dir="rtl"]');
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const parent = row.node.children.length > 0;
    const open = parent && isOpen(row.node, row.depth);
    if (event.key === 'ArrowDown') move(current + 1);
    else if (event.key === 'ArrowUp') move(current - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(list.length - 1);
    else if (event.key === forward) {
      if (open) move(current + 1);
      else if (parent) set(row.node.span, true);
    } else if (event.key === back) {
      if (open) set(row.node.span, false);
      else {
        let index = current - 1;
        while (index >= 0 && list[index]!.depth >= row.depth) index -= 1;
        if (index >= 0) move(index);
      }
    } else if (event.key === 'Enter' || event.key === ' ') onSelect(row.node.span);
    else return;
    event.preventDefault();
  };

  const all = place.size;
  const shown = Math.min(SHOWN, list.length);
  const showWhole = (to: boolean) => {
    // All of them: also what stands in closed branches.
    if (to) setChosen(new Map([...place.keys()].map((span) => [span, true])));
    else if (element.current) element.current.scrollTop = 0;
    setWhole(to);
  };

  if (list.length === 0) return <p className={mutedText}>{labels?.empty ?? say('No spans')}</p>;
  const frame = (
    <div
      ref={(node) => {
        element.current = node;
        ref(node);
      }}
      onScroll={onScroll}
      className={cn('min-w-0 overflow-auto', !whole && 'max-h-(--height-steps)')}
    >
      <div role="tree" aria-label={labels?.tree ?? say('Spans')} onKeyDown={onKeyDown}>
        <div role="none" style={{ height: before }} />
        {list.slice(first, last).map(({ node, depth, posinset, setsize }, index) => {
          const parent = node.children.length > 0;
          const open = parent && isOpen(node, depth);
          // One row is reachable by the Tab key: the current one, or the first drawn.
          const drawn = current >= first && current < last ? current - first : 0;
          return (
            <div
              key={node.span}
              role="treeitem"
              data-span={node.span}
              aria-level={depth + 1}
              aria-posinset={posinset}
              aria-setsize={setsize}
              aria-selected={node.span === selected}
              {...(parent && { 'aria-expanded': open })}
              tabIndex={index === drawn ? 0 : -1}
              onClick={() => {
                setActive(node.span);
                onSelect(node.span);
              }}
              className={cn(
                'relative flex w-full min-w-0 cursor-pointer items-center gap-x-2 rounded-row pe-2 max-md:grid max-md:grid-cols-[auto_auto_auto_1fr_auto_auto] max-md:content-start text-small hover:bg-quiet active:bg-quiet-pressed aria-selected:bg-chosen aria-selected:font-semibold',
                focusRing,
              )}
              style={{
                // Rows have one height; a long name is cut, so that the time and the cost always stay.
                height: 'var(--table-row-height)',
                paddingInlineStart: `calc(var(--space-4) * ${Math.min(depth, INDENT_STOPS)})`,
              }}
            >
              <span
                aria-hidden
                className="flex size-5 shrink-0 items-center justify-center"
                onClick={(event) => {
                  if (!parent) return;
                  event.stopPropagation();
                  set(node.span, !open);
                }}
              >
                {parent && (
                  <ChevronRight className={cn('size-4 rtl:rotate-180', open && 'rotate-90!')} />
                )}
              </span>
              <span className="shrink-0 rounded-badge bg-quiet px-1 text-small text-text-muted max-md:col-start-2 max-md:row-start-2">
                {labels?.kind?.(node.kind) ?? node.kind}
              </span>
              <bdi
                data-whole
                title={node.name}
                className="min-w-0 truncate max-md:col-span-5 max-md:col-start-2 max-md:row-start-1"
              >
                {node.name}
              </bdi>
              {node.status === 'error' && (
                <span className="shrink-0 max-md:col-start-3 max-md:row-start-2">
                  <State tone="danger">{labels?.failed ?? say('Failed')}</State>
                </span>
              )}
              {/* Where there is little room the bar lies under the words, so that no name gives way to it. */}
              <span
                aria-hidden
                className="absolute inset-x-2 bottom-1 h-1 rounded-full bg-border md:max-wide:relative md:max-wide:inset-x-auto md:max-wide:bottom-auto md:max-wide:ms-auto md:max-wide:h-2 md:max-wide:w-1/5 md:max-wide:shrink-0"
              >
                <span
                  data-bar
                  className={cn(
                    'absolute inset-y-0 min-w-1 rounded-full',
                    node.status === 'error' ? 'bg-danger' : 'bg-data-1',
                  )}
                  style={{
                    insetInlineStart: `${place.get(node.span)?.left ?? 0}%`,
                    width: `${place.get(node.span)?.width ?? 0}%`,
                  }}
                />
                {!!place.get(node.span)?.lost && (
                  <span
                    data-lost
                    className="absolute inset-y-0 min-w-1 rounded-full bg-warning"
                    style={{
                      insetInlineStart: `${place.get(node.span)!.left}%`,
                      width: `${place.get(node.span)!.lost}%`,
                    }}
                  />
                )}
              </span>
              <span className="sr-only">
                {(labels?.after ?? ((start) => say('starts after {{start}}', { start })))(
                  duration(place.get(node.span)?.after ?? 0),
                )}
              </span>
              <bdi className="min-w-7 shrink-0 text-end text-small text-text-muted tabular-nums max-md:col-start-5 max-md:row-start-2 md:ms-auto md:max-wide:ms-0">
                {duration(node.ms)}
              </bdi>{' '}
              <bdi className="min-w-7 shrink-0 text-end text-small text-text-muted tabular-nums max-md:col-start-6 max-md:row-start-2">
                {cost(node.credits)}
              </bdi>
            </div>
          );
        })}
        <div role="none" style={{ height: after }} />
      </div>
    </div>
  );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {frame}
      {(whole || shown < all) && (
        <Part
          words={(labels?.part ?? ((some, of) => say('{{some}} of {{of}} steps', { some, of })))(
            shown,
            all,
          )}
          whole={whole}
          {...(all <= MOST_AT_ONCE && { onWhole: showWhole })}
          labels={{ all: labels?.showAll, fewer: labels?.showFewer }}
        />
      )}
    </div>
  );
}
