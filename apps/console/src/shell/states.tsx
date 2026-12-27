// The states every page has.
import {
  Button,
  EmptyState,
  ErrorState,
  Link,
  PageHeader,
  Skeleton,
  usePageTabs,
  buttonClass,
} from '@iraven/odin-ui';
import type { SkeletonShape } from '@iraven/odin-ui';
import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useLocation } from 'react-router';

import { ApiError } from '../api/client';
import { errorLabels, shown } from '../api/errors';
import { downProducts, watchProducts } from '../api/health';
import type { Role } from '../permissions';
import { productOf } from './nav';

/** What comes, in its shape; it is seen after 400 ms. */
export function PageSkeleton({ shape = 'lines' }: { shape?: SkeletonShape }) {
  const { t } = useTranslation();
  return <Skeleton shape={shape} label={t('common.loading')} />;
}

/** In place of a page whose file is on its way: the tabs of its place stay where they are. */
export function PageComing() {
  const tabs = usePageTabs();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* As high as a title with its line. */}
      <div aria-hidden className="h-7" />
      {tabs}
      <PageSkeleton />
    </div>
  );
}

/** The page of an object that cannot be shown: the heading of its kind, and why. */
export function Missing({ title, text, back }: { title: string; text: string; back: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} />
      <Empty
        text={text}
        action={
          <RouterLink to={back} className={buttonClass()}>
            {t('common.backToList')}
          </RouterLink>
        }
      />
    </div>
  );
}

/** One line is the title; with a title the line says what to do. */
export function Empty({
  title,
  text,
  action,
}: {
  title?: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-card border border-border bg-card">
      <EmptyState title={title ?? text} text={title && text} action={action} />
    </div>
  );
}

interface Query<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isFetching: boolean;
  /** "paused" while there is no network. */
  fetchStatus?: string;
  refetch: () => unknown;
}

export interface PageStateProps<T> {
  query: Query<T>;
  isEmpty: (data: T) => boolean;
  /** What this is, and the one action that fills it. */
  empty: { title?: string; text: string; action?: ReactNode };
  /** What the shape is of while it loads. */
  shape?: SkeletonShape;
  /** Shown while it loads, in place of the shape. */
  waiting?: ReactNode;
  /** What could not be read, as the title of the failure. */
  what?: string;
  children: (data: T) => ReactNode;
}

/**
 * The error with the name of the product, where the line above the page says that it does not answer:
 * one cause in the same words.
 * An error with another cause, such as a refusal, always says its own.
 */
export function useCause() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const down = useSyncExternalStore(watchProducts, downProducts);
  const product = productOf(pathname);
  const told = product !== undefined && down.includes(product);
  return <E extends { message: string }>(error: E, thrown: unknown) =>
    told && thrown instanceof ApiError && [0, 502, 503, 504].includes(thrown.status)
      ? { ...error, message: t('common.noAnswer', { product: t(`products.${product}`) }) }
      : error;
}

/** Nothing was read, and nothing is asked until the network is back. */
export const isOffline = (query: { fetchStatus?: string; data: unknown }) =>
  query.fetchStatus === 'paused' && query.data === undefined;
export const offlineError = (t: (key: string) => string) => ({
  code: 'offline',
  message: t('common.offline'),
});

/** Loading, error and empty, around what a page shows. */
export function PageState<T>({ query, isEmpty, empty, children, ...rest }: PageStateProps<T>) {
  const { t, i18n } = useTranslation();
  const offline = isOffline(query);
  const { shape, waiting, what } = rest;
  const cause = useCause();
  if (query.isPending && !offline) return waiting ?? <PageSkeleton {...(shape && { shape })} />;
  const failed =
    query.error || offline ? (
      <ErrorState
        error={offline ? offlineError(t) : cause(shown(i18n, query.error), query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        labels={{
          ...errorLabels(t),
          ...(what && { title: what }),
          ...(!offline && { kept: t('common.kept') }),
        }}
      />
    ) : null;
  if (query.data === undefined) return failed;
  return (
    <>
      {failed}
      {isEmpty(query.data) ? <Empty {...empty} /> : children(query.data)}
    </>
  );
}

export function NoPermission({ role }: { role: Role }) {
  const { t } = useTranslation();
  const name = t(`common.role.${role}`);
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <PageHeader
        title={t('page.noPermission.title')}
        description={t('page.noPermission.text', { role: name })}
      />
      <Link asChild>
        <RouterLink to="/">{t('page.notFound.home')}</RouterLink>
      </Link>
    </div>
  );
}

export function NotFound({ notInstalled = false }: { notInstalled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <PageHeader
        title={t('page.notFound.title')}
        description={t(notInstalled ? 'page.notFound.notInstalled' : 'page.notFound.text')}
      />
      <Link asChild>
        <RouterLink to="/">{t('page.notFound.home')}</RouterLink>
      </Link>
    </div>
  );
}

interface LoadFailedProps {
  onRetry: () => void;
  title?: string;
  text?: string;
}

export function LoadFailed({ onRetry, title, text }: LoadFailedProps) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex min-w-0 flex-col items-start gap-3">
      <PageHeader
        title={title ?? t('page.loadFailed.title')}
        description={text ?? t('page.loadFailed.text')}
      />
      <Button variant="primary" onClick={onRetry}>
        {t('page.loadFailed.retry')}
      </Button>
    </div>
  );
}
