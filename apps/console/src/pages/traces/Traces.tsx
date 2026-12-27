// The list of traces.
import { Button, buttonClass, PageHeader } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useTraceCounts, useTraces } from '../../api/hooks/saga';
import { startPage } from '../../api/products';
import { useMember } from '../../auth/useMember';
import { useCause } from '../../shell/states';
import { tableState } from './common';
import { addDays, today, zone } from '../meter/days';
import { instantsOf } from './filter';
import { Filters, isFilter, useFilter } from './Filters';
import { countOf, ReadyViews, RefusedOnly, unviewed } from './Tools';
import { TraceTable } from './TraceTable';
import { Views } from './Views';
import { Found, WordsField } from './Words';

export default function Traces({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const { query, filter } = useFilter();
  const [params, setParams] = useSearchParams();
  const list = useTraces(query);
  const counts = useTraceCounts(unviewed(query));
  const { can, isOn } = useMember();
  const mayRead = can('saga.content.read');
  const start = startPage(isOn);
  const [words, setWords] = useState('');
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const count = counts.data && countOf(counts.data, query);
  const ranged = 'from' in query || 'to' in query;
  const searched = mayRead && words !== '';
  const line = [
    t(Object.keys(query).length > 0 ? 'page.traces.textFiltered' : 'page.traces.text'),
    count !== undefined &&
      t(`page.traces.counted.${ranged ? 'range' : 'day'}`, {
        number: count.toLocaleString(i18n.language),
      }),
  ];
  const filtered = [...params.keys()].some(isFilter);
  // Nothing found, nothing lately, and nothing in days that were chosen each have their own next step.
  const kind = filtered ? 'filtered' : ranged ? 'range' : 'day';
  const empty = {
    title: t(`page.traces.none.${kind}`),
    text: t(`page.traces.none.${kind}Text`),
    action:
      kind === 'range' ? (
        start && (
          <Link to={start} className={buttonClass()}>
            {t('page.traces.none.start')}
          </Link>
        )
      ) : (
        <Button
          onClick={() => {
            const next = new URLSearchParams();
            const days = { from: addDays(today(zone()), -6), to: today(zone()) };
            const time = filtered
              ? { from: params.get('from'), to: params.get('to') }
              : instantsOf(days);
            for (const [key, value] of Object.entries(time)) if (value) next.set(key, value);
            setParams(next);
          }}
        >
          {t(filtered ? 'page.traces.none.all' : 'page.traces.none.week')}
        </Button>
      ),
  };
  const cause = useCause();
  const state = tableState(i18n, list);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={line.filter(Boolean).join(' ')} />
      <Filters
        chips={<RefusedOnly />}
        more={(close) => (
          <>
            <ReadyViews counts={counts.data} />
            {mayRead && (
              <WordsField
                onSearch={(asked) => {
                  setWords(asked);
                  // What was found stands under the fields.
                  if (asked) close();
                }}
              />
            )}
          </>
        )}
        end={
          <>
            <Views filter={filter} />
            {/* The table puts its choice of columns here. */}
            <span ref={setEnd} />
          </>
        }
      />
      {searched ? (
        <Found words={words} filter={filter} onClose={() => setWords('')} />
      ) : (
        <TraceTable
          label={title}
          empty={empty}
          onRetry={() => void list.refetch()}
          rows={list.data?.pages.flatMap((page) => page.traces) ?? []}
          loading={state.loading}
          {...(state.error && { error: cause(state.error, list.error) })}
          hasMore={list.hasNextPage}
          onLoadMore={() => void list.fetchNextPage()}
          chooserIn={end}
        />
      )}
    </div>
  );
}
