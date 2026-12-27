// What stands around the page of a share link in place of the console: the direction of the document,
// and words where the page itself cannot be had or drawn.
import { Button, DocumentDirection, PageHeader, Skeleton } from '@iraven/odin-ui';
import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Only this address: an id or a name of a caller may end in the same word. */
export const isShared = (pathname: string) => /^\/console\/shared-trace\/?$/.test(pathname);

function Away() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-w-0 flex-col items-start gap-4 p-4">
      <PageHeader title={t('page.sharedTrace.awayTitle')} />
      <p role="alert">{t('page.sharedTrace.away')}</p>
      {/* A script that did not come is asked for again only by a new load. */}
      <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
    </main>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <Away /> : this.props.children;
  }
}

export function Frame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <DocumentDirection>
      <Boundary>
        <Suspense fallback={<Skeleton label={t('common.loading')} count={6} />}>
          {children}
        </Suspense>
      </Boundary>
    </DocumentDirection>
  );
}
