// The tools of a list of traces: ready views, one field of search and the active filters as marks that
// can be removed. All of it is the address.
import { Button, buttonClass, Input, ToggleChip } from '@iraven/odin-ui';
import { X } from 'lucide-react';
import { useRef, useState, type Ref, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import type { useTraceCounts } from '../../api/hooks/saga';
import { lists, single, statuses } from './filter';

type Counts = NonNullable<ReturnType<typeof useTraceCounts>['data']>;

/** Each view is a filter of its own two names; the rest of the filter stays. */
const ready = [
  { id: 'all', count: 'all' },
  { id: 'failed', count: 'failed', status: 'failed' },
  { id: 'refused', count: 'refused', status: 'refused' },
  { id: 'long', count: 'slow', min_ms: '10000' },
] as const;
const viewed = ['status', 'min_ms'];

/** The filter without what the ready views set: the service counts each of them for it. */
export const unviewed = <T,>(query: Record<string, T>) =>
  Object.fromEntries(Object.entries(query).filter(([key]) => !viewed.includes(key)));

/** How many the list has, where it is one of the ready views; the service counts no other. */
export function countOf(counts: Counts, query: Record<string, unknown>): number | undefined {
  const view = ready.find(
    (one) =>
      query['status'] === ('status' in one ? one.status : undefined) &&
      query['min_ms'] === ('min_ms' in one ? one.min_ms : undefined),
  );
  return view && counts[view.count];
}

/** The one filter that is asked for most, in the row itself. */
export function RefusedOnly() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  return (
    <ToggleChip
      label={t('page.traces.refusedOnly')}
      pressed={params.get('status') === 'refused'}
      onPressedChange={(on) => {
        const next = new URLSearchParams(params);
        if (on) next.set('status', 'refused');
        else next.delete('status');
        setParams(next);
      }}
    />
  );
}

export function ReadyViews({ counts }: { counts: Counts | undefined }) {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  return (
    <nav aria-label={t('page.traces.ready.title')} className="flex min-w-0 flex-wrap gap-1">
      {ready.map((view) => {
        const next = new URLSearchParams(params);
        for (const key of viewed) next.delete(key);
        if ('status' in view) next.set('status', view.status);
        if ('min_ms' in view) next.set('min_ms', view.min_ms);
        const current = viewed.every((key) => params.get(key) === next.get(key));
        const count = counts?.[view.count];
        return (
          <Link
            key={view.id}
            to={{ search: next.toString() }}
            aria-current={current ? 'page' : undefined}
            className={`${buttonClass()} px-3! aria-[current=page]:border-line-control aria-[current=page]:bg-chosen`}
          >
            {t(`page.traces.ready.${view.id}`)}
            {count !== undefined && ' '}
            {count !== undefined && (
              <bdi className="text-text-muted">{count.toLocaleString(i18n.language)}</bdi>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** A name or an id; the words of the content have a field of their own (Words.tsx). */
export function Search({ field }: { field: Ref<HTMLInputElement> }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  return (
    <form
      data-passing
      role="search"
      className="min-w-0 max-md:w-full md:max-w-(--width-cell) md:grow md:basis-(--width-search)"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const text = String(new FormData(form).get('find') ?? '').trim();
        if (!text) return;
        const key = text.startsWith('usr_') ? 'user' : text.startsWith('ses_') ? 'session' : 'name';
        const next = new URLSearchParams(params);
        next.set(key, text);
        setParams(next);
        form.reset();
      }}
    >
      <Input
        ref={field}
        name="find"
        type="search"
        maxLength={256}
        aria-label={t('page.traces.search')}
        placeholder={t('page.traces.searchHint')}
      />
    </form>
  );
}

/**
 * One mark for each filter of the address, the time aside: its own control shows it. A mark that is
 * removed gives the focus to the next one, and the last gives it to the field of the search.
 */
export function Marks({
  search,
  refusedSaid = false,
}: {
  search: RefObject<HTMLInputElement | null>;
  /** The page has the filter "Refused only", which says that one itself. */
  refusedSaid?: boolean;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const list = useRef<HTMLUListElement>(null);
  const [gone, setGone] = useState({ words: '', address: '' });
  // An address can hold thousands.
  const known = (key: string) =>
    [...single, ...lists].some((one) => one === key && key !== 'from' && key !== 'to');
  // One that is there twice is removed at once, so it has one mark.
  const all = new Map(
    [...params]
      .filter(([key]) => known(key) || key.startsWith('tag.') || key.startsWith('score.'))
      .filter(([key, value]) => !(refusedSaid && key === 'status' && value === 'refused'))
      .map((one) => [JSON.stringify(one), one]),
  );
  const marks = [...all].slice(0, 20);
  const label = (key: string) => {
    if (key.startsWith('tag.')) return t('page.trace.tag', { name: key.slice(4) });
    if (key.startsWith('score.')) return t('page.traces.filter.score_name');
    return t(`page.traces.filter.${key}`);
  };
  const remove = (at: number, key: string, value: string, words: string) => {
    const buttons = [...(list.current?.querySelectorAll('button') ?? [])];
    (buttons[at + 1] ?? buttons[at - 1] ?? search.current)?.focus();
    const next = new URLSearchParams(params);
    next.delete(key, value);
    setGone({ words, address: next.toString() });
    setParams(next);
  };
  return (
    <>
      {marks.length > 0 && (
        <ul
          ref={list}
          aria-label={t('page.traces.active')}
          className="flex min-w-0 flex-wrap gap-2"
        >
          {marks.map(([id, [key, value]], at) => {
            const status = key === 'status' && statuses.find((one) => one === value);
            const words = `${label(key)}: ${status ? t(`page.traces.status.${status}`) : value}`;
            return (
              <li key={id} className="min-w-0">
                <Button
                  variant="secondary"
                  aria-label={t('page.traces.remove', { filter: words })}
                  onClick={() => remove(at, key, value, words)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="wrap-anywhere">{words}</span>
                    <X aria-hidden className="size-4 shrink-0" />
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" className="sr-only">
        {gone.words &&
          gone.address === params.toString() &&
          t('page.traces.removed', { filter: gone.words })}
      </p>
    </>
  );
}
