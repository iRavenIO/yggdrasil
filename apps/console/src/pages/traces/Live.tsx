// The newest spans as they are written.
import { Button, PageHeader, State as Badge, useWindow } from '@iraven/odin-ui';
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { apiStream } from '../../api/client';
import { errorText } from '../../api/errors';
import { dollars } from '../meter/amounts';
import { pathOf, when } from './common';
import { readFilter } from './filter';
import { Filters } from './Filters';
import { follow, sleep } from './follow';
import type { LiveSpan, State } from './follow';
import { useNameOf } from '../../shell/useNameOf';
import { duration } from '../../shell/duration';

export const KEPT = 500;

interface Rows {
  shown: LiveSpan[];
  /** What waits while the list is held. Newest first, as the shown rows. */
  waiting: LiveSpan[];
  held: boolean;
  skipped: number;
}
type Change =
  | { type: 'span'; span: LiveSpan }
  | { type: 'skipped'; count: number }
  | { type: 'hold'; held: boolean };

/** A batch that comes again sends its spans again: one row for a span, the later one. */
const newest = (first: LiveSpan[], rest: LiveSpan[]) => {
  const rows = new Map<string, LiveSpan>();
  for (const span of [...first, ...rest]) {
    const key = JSON.stringify([span.trace, span.span]);
    if (!rows.has(key)) rows.set(key, span);
  }
  return [...rows.values()].slice(0, KEPT);
};

export function reduce(rows: Rows, change: Change): Rows {
  if (change.type === 'skipped') return { ...rows, skipped: rows.skipped + change.count };
  if (change.type === 'span') {
    return rows.held
      ? { ...rows, waiting: newest([change.span], rows.waiting) }
      : { ...rows, shown: newest([change.span], rows.shown) };
  }
  if (change.held) return { ...rows, held: true };
  return { ...rows, held: false, shown: newest(rows.waiting, rows.shown), waiting: [] };
}

export default function Live({ title }: { title: string }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { query } = readFilter(params, true);
  const asked = JSON.stringify(query);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.live.text')} />
      <Filters live />
      {/* Another filter is another stream, with its own rows. */}
      <Stream key={asked} asked={asked} />
    </div>
  );
}

function Stream({ asked }: { asked: string }) {
  const { t, i18n } = useTranslation();
  const [rows, change] = useReducer(reduce, { shown: [], waiting: [], held: false, skipped: 0 });
  const [state, setState] = useState<{ state: State; why?: string }>({ state: 'connecting' });
  const [paused, setPaused] = useState(false);
  // A person reads the list: the focus or the pointer is in it, or it is scrolled.
  const [focused, setFocused] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const held = paused || focused || pointed || scrolled;
  // Before anything is painted or another event is taken in.
  useLayoutEffect(() => change({ type: 'hold', held }), [held]);

  const nameOf = useNameOf(rows.shown.map((span) => span.user));
  const words = useRef(i18n);
  useEffect(() => {
    const stop = new AbortController();
    void follow({
      open: (signal) => {
        const query: Record<string, unknown> = JSON.parse(asked);
        return apiStream('/saga/v1/live', { query, signal });
      },
      onSpan: (span) => change({ type: 'span', span }),
      onSkipped: (count) => change({ type: 'skipped', count }),
      onState: (next, error) =>
        setState({ state: next, ...(error && { why: errorText(words.current, error) }) }),
      sleep,
      signal: stop.signal,
    });
    return () => stop.abort();
  }, [asked]);

  const { ref, onScroll, first, last, before, after } = useWindow(rows.shown.length);
  const tooLarge = t('page.meter.tooLarge');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button onClick={() => setPaused(!paused)}>
          {t(paused ? 'page.live.goOn' : 'page.live.pause')}
        </Button>
        <p role="status" className="text-body text-text-muted wrap-anywhere">
          {t(`page.live.state.${state.state}`)}
          {state.why && ` ${state.why}`}
          {paused && ` ${t('page.live.paused')}`}
        </p>
        {/* The counts are not announced: they change many times a second. */}
        <p className="text-body text-text-muted">
          {t('page.live.kept', { count: rows.shown.length })}
        </p>
        {rows.waiting.length > 0 && (
          <p className="text-body text-text-muted">
            {t('page.live.waiting', { count: rows.waiting.length })}
          </p>
        )}
        {rows.skipped > 0 && (
          <p className="text-body text-warning">
            {t('page.live.skipped', { count: rows.skipped })}
          </p>
        )}
      </div>
      {rows.shown.length === 0 ? (
        <p className="text-body text-text-muted">{t('page.live.empty')}</p>
      ) : (
        <div
          ref={ref}
          onScroll={(event) => {
            onScroll(event);
            setScrolled(event.currentTarget.scrollTop > 0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
          onPointerEnter={() => setPointed(true)}
          onPointerLeave={() => setPointed(false)}
          className="max-h-editor min-w-0 overflow-auto rounded-card border border-border bg-card tabular-nums"
        >
          <ul aria-label={t('page.live.list')}>
            <li aria-hidden style={{ height: before }} />
            {rows.shown.slice(first, last).map((span, index) => {
              const to = pathOf('traces', span.trace);
              const name = <bdi>{span.name || span.trace}</bdi>;
              return (
                <li
                  key={JSON.stringify([span.trace, span.span])}
                  aria-setsize={rows.shown.length}
                  aria-posinset={first + index + 1}
                  className="flex w-max min-w-full items-center gap-3 px-3 text-small"
                  // Rows have one height; a long name does not wrap but the list scrolls.
                  style={{ height: 'var(--table-row-height)' }}
                >
                  <span className="text-text-muted">{when(t, span.at)}</span>
                  {to ? (
                    <RouterLink className="hover:underline" to={to}>
                      {name}
                    </RouterLink>
                  ) : (
                    name
                  )}
                  <span>{span.kind}</span>
                  <bdi>{span.model}</bdi>
                  <bdi>{nameOf.said(span.user)}</bdi>
                  {/* The list of a phone is wider than its window; how it went is seen first. */}
                  <span className="ms-auto max-md:-order-1 max-md:ms-0 max-md:empty:hidden">
                    {span.status === 'error' && (
                      <Badge tone="danger">{t('page.trace.failed')}</Badge>
                    )}
                  </span>
                  <span className="flex items-center gap-3 text-text-muted">
                    <bdi>{duration(t, span.ms)}</bdi>
                    <bdi>{dollars(span.credits, tooLarge)}</bdi>
                  </span>
                </li>
              );
            })}
            <li aria-hidden style={{ height: after }} />
          </ul>
        </div>
      )}
    </div>
  );
}
