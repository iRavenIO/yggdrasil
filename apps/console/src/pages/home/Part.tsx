// One part of the overview: it loads and fails for itself, and keeps what it had, with its time.
import { Card, Skeleton } from '@iraven/odin-ui';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PageState } from '../../shell/states';
import { stamp } from '../../shell/stamp';

interface Query<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isFetching: boolean;
  fetchStatus: string;
  dataUpdatedAt: number;
  refetch: () => unknown;
}

export function Part<T>(props: {
  title: string;
  /** The title names the part for who cannot see it, and is not drawn. Else the part is a card. */
  unseen?: boolean;
  query: Query<T>;
  /** What stands here while it is read. */
  waiting?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { title, unseen, query, waiting, children } = props;
  const { t } = useTranslation();
  const id = useId();
  // Not renewed: the last question failed, or there is no network to ask.
  const old = Boolean(query.error) || query.fetchStatus === 'paused';
  const content = (
    <>
      {old && query.data !== undefined && (
        <p className="text-small text-text-muted">
          {t('page.overview.old', {
            when: stamp(t, new Date(query.dataUpdatedAt).toISOString()),
          })}
        </p>
      )}
      <PageState
        query={query}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.overview.notRead')}
        waiting={waiting ?? <Skeleton label={null} />}
      >
        {children}
      </PageState>
    </>
  );
  // What could not be read keeps its title, else nobody knows what is missing.
  const missing = old && query.data === undefined;
  if (!unseen || missing) return <Card title={title}>{content}</Card>;
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <h2 id={id} className="sr-only">
        {title}
      </h2>
      {content}
    </section>
  );
}
