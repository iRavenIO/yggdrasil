// Search of the words of questions and answers, for who may read them. The words stay in the memory
// of the page: they are in no address and in no saved view.
import { Button, Field, Input } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useFound } from '../../api/hooks/saga';
import type { Filter } from '../../api/hooks/saga';
import { listError, pathOf } from './common';

export function WordsField({ onSearch }: { onSearch: (words: string) => void }) {
  const { t } = useTranslation();
  return (
    <form
      data-passing
      className="flex min-w-0 flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(String(new FormData(event.currentTarget).get('words') ?? '').trim());
      }}
    >
      <Field label={t('page.traces.words.field')}>
        <Input name="words" type="search" maxLength={1000} autoComplete="off" />
      </Field>
      <Button type="submit">{t('page.traces.words.search')}</Button>
    </form>
  );
}

export function Found({
  words,
  filter,
  onClose,
}: {
  words: string;
  filter: Filter;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const found = useFound(words, filter);
  const traces = found.data?.pages.flatMap((page) => page.traces) ?? [];
  return (
    <div className="flex min-w-0 flex-col items-start gap-4">
      <Button onClick={onClose}>{t('page.traces.words.close')}</Button>
      {found.error && (
        <p role="alert" className="text-danger">
          {listError(i18n, found.error).message}
        </p>
      )}
      {found.isFetching && <p role="status">{t('common.loading')}</p>}
      {found.data && traces.length === 0 && <p>{t('page.traces.none.filtered')}</p>}
      {traces.length > 0 && (
        <ul
          aria-label={t('page.traces.words.found')}
          className="flex w-full min-w-0 flex-col divide-y divide-border rounded-card border border-border bg-card px-4"
        >
          {traces.map((one) => {
            const to = pathOf('traces', one.trace);
            const id = <bdi>{one.trace}</bdi>;
            return (
              <li key={one.trace} className="flex min-w-0 flex-col gap-1 py-3">
                {to ? (
                  <Link className="self-start font-semibold wrap-anywhere hover:underline" to={to}>
                    {id}
                  </Link>
                ) : (
                  <span className="wrap-anywhere">{id}</span>
                )}
                {one.hits.map((hit, index) => (
                  <p key={index} className="flex min-w-0 flex-wrap gap-x-2 text-body">
                    <span className="text-text-muted">
                      {t(`page.traces.words.side.${hit.side}`)}
                    </span>
                    <bdi className="min-w-0 wrap-anywhere">{hit.snippet}</bdi>
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {found.hasNextPage && (
        <Button loading={found.isFetchingNextPage} onClick={() => void found.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  );
}
