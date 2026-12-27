// The record of events. What an event holds is only ever shown as text.
import {
  Button,
  Card,
  DataTable,
  Drawer,
  Field,
  Input,
  JsonView,
  PageHeader,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { errorLabels, shown } from '../../api/errors';
import type { components, operations } from '../../api/generated/odin';
import { useNameOf } from '../../shell/useNameOf';
import { Moment, moment } from './Moment';

type Event = components['schemas']['Event'];
type EventList = operations['listEvents']['responses'][200]['content']['application/json'];

const FIELDS = ['type', 'actor', 'id', 'from', 'to'] as const;
const empty = { type: '', actor: '', id: '', from: '', to: '' };

const instant = (local: string) => (local ? new Date(local).toISOString() : undefined);

/** Seven days ago, as a field of a date and a time writes it. */
function weekAgo() {
  const at = new Date();
  at.setDate(at.getDate() - 7);
  at.setMinutes(at.getMinutes() - at.getTimezoneOffset());
  return at.toISOString().slice(0, 16);
}

export default function Events({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const [typed, setTyped] = useState(empty);
  const [asked, setAsked] = useState(empty);
  const [open, setOpen] = useState<Event>();
  const [more, setMore] = useState(false);
  const events = useInfiniteQuery({
    queryKey: ['odin', 'events', asked],
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      api<EventList>('GET', '/odin/v1/events', {
        query: {
          type: asked.type || undefined,
          actor: asked.actor || undefined,
          id: asked.id || undefined,
          from: instant(asked.from),
          to: instant(asked.to),
          cursor: pageParam || undefined,
        },
        signal,
      }),
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const nameOf = useNameOf(
    (events.data?.pages ?? []).flatMap((page) => page.events.map((one) => one.actor?.id)),
  );
  const kinds: Record<string, string> = {
    user: t('page.events.by.user'),
    key: t('page.events.by.key'),
    internal: t('page.events.by.internal'),
  };
  const actor = (one: Event) =>
    one.actor
      ? `${kinds[one.actor.kind ?? ''] ?? one.actor.kind} ${nameOf.said(one.actor.id ?? '')}`
      : '';
  const columns: ColumnDef<Event>[] = [
    {
      id: 'at',
      header: t('page.events.at'),
      cell: ({ row }) => <Moment at={row.original.at} />,
    },
    {
      id: 'type',
      header: t('page.events.type'),
      cell: ({ row }) => row.original.type,
      onCard: 'title',
      cut: true,
    },
    {
      id: 'actor',
      header: t('page.events.actor'),
      cell: ({ row }) => actor(row.original) || t('common.dash'),
      onCard: 'plain',
      cut: true,
    },
  ];
  const filtered = FIELDS.some((name) => asked[name] !== '');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAsked(typed);
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.events.text')} />
      <Card>
        <form
          data-passing
          onSubmit={submit}
          className="grid min-w-0 grid-cols-1 items-end gap-3 md:grid-cols-3 md:gap-4"
        >
          {FIELDS.map((name, n) => (
            // On a phone the list is not pushed away by five fields.
            <div
              key={name}
              className={`min-w-0 *:max-w-full ${n > 0 && !more ? 'max-md:hidden' : ''}`}
            >
              <Field label={t(`page.events.filter.${name}`)}>
                <Input
                  type={name === 'from' || name === 'to' ? 'datetime-local' : 'text'}
                  value={typed[name]}
                  onChange={(e) => setTyped({ ...typed, [name]: e.target.value })}
                />
              </Field>
            </div>
          ))}
          <div className="flex min-w-0 gap-2 max-md:*:grow">
            <Button type="submit">{t('page.events.apply')}</Button>
            <span className="md:hidden">
              <Button
                variant="quiet"
                className="w-full"
                aria-expanded={more}
                onClick={() => setMore(!more)}
              >
                {t(more ? 'page.events.fewer' : 'page.events.more')}
              </Button>
            </span>
          </div>
        </form>
      </Card>
      <DataTable
        columns={columns}
        rows={events.data?.pages.flatMap((page) => page.events) ?? []}
        rowId={(one) => one.id}
        loading={events.isPending}
        {...(events.error && { error: shown(i18n, events.error) })}
        hasMore={events.hasNextPage}
        onLoadMore={() => void events.fetchNextPage()}
        onRowOpen={setOpen}
        onRetry={() => void events.refetch()}
        empty={{
          title: t('page.events.empty'),
          text: t(filtered ? 'page.events.emptyFiltered' : 'page.events.emptyDay'),
          action: (
            <Button
              onClick={() => {
                const next = filtered ? empty : { ...empty, from: weekAgo() };
                setTyped(next);
                setAsked(next);
              }}
            >
              {t(filtered ? 'page.events.clear' : 'page.events.week')}
            </Button>
          ),
        }}
        labels={{ table: title, loadMore: t('common.loadMore'), error: errorLabels(t) }}
      />
      <Drawer
        title={open?.type ?? title}
        open={open !== undefined}
        onOpenChange={(next) => !next && setOpen(undefined)}
      >
        {open && (
          <div className="flex min-w-0 flex-col gap-3 text-body wrap-anywhere">
            <p className="text-text-muted">
              {[moment(open.at), actor(open)].filter(Boolean).join(' · ')}
            </p>
            <JsonView value={open.data} />
          </div>
        )}
      </Drawer>
    </div>
  );
}
