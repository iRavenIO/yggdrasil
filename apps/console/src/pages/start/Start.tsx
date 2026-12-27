// The first call in three steps: a key, a call, its trace. Each step
// is done when a server says so, and none waits for another.
import { ErrorState, InCard, PageHeader, State } from '@iraven/odin-ui';
import { useEffect, useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { errorLabels, shown } from '../../api/errors';
import { useMember } from '../../auth/useMember';
import { CallStep } from './CallStep';
import { KeyStep } from './KeyStep';
import { forgetSent } from './mark';
import { useAnswered, useArrived, useOwnKey, useSend } from './queries';
import { TraceStep } from './TraceStep';

export default function Start({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const own = useOwnKey();
  const sent = useSend();
  const mine = useAnswered('user', me.id);
  const ofKey = useAnswered('key', own.key?.id);
  // The answer that was just given is known before the meter has written it.
  const call = sent.said?.call || mine.data || ofKey.data || undefined;
  const metered = Boolean(mine.data || ofKey.data);
  useEffect(() => {
    if (metered) forgetSent();
  }, [metered]);
  // The trace is Saga's: without it the call is the last step.
  const saga = me.isOn('saga');
  const trace = useArrived(saga ? call : undefined);
  const answered = {
    done: sent.said !== undefined || call !== undefined,
    // Only a "no" to every question says that there was no call yet.
    known: mine.data !== undefined && own.known && (!own.key || ofKey.data !== undefined),
    error: mine.error ?? ofKey.error,
    isFetching: mine.isFetching || ofKey.isFetching,
    refetch: () => {
      void mine.refetch();
      if (own.key) void ofKey.refetch();
    },
  };
  // The first step that is not done and that this member can do; none while that is not known.
  const makes = me.can('heimdall.keys.write');
  const present =
    makes && !own.key
      ? own.known && 1
      : !answered.done
        ? answered.known && 2
        : saga && trace.data !== true && 3;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title={title}
        description={t(saga ? 'page.start.text' : 'page.start.textNoTrace')}
      />
      <ol className="flex min-w-0 flex-col gap-3">
        <Step title={t('page.start.key')} number={1} present={present} done={own.key !== undefined}>
          <KeyStep own={own} main={present === 1} />
        </Step>
        <Step title={t('page.start.call')} number={2} present={present} done={answered.done}>
          <CallStep sent={sent} answered={answered} main={present === 2} />
        </Step>
        {saga && (
          <Step
            title={t('page.start.trace')}
            number={3}
            present={present}
            done={trace.data === true}
          >
            <TraceStep call={call} trace={trace} main={present === false} />
          </Step>
        )}
      </ol>
    </div>
  );
}

function Step({
  title,
  number,
  present,
  done,
  children,
}: {
  title: string;
  number: number;
  /** The number of the present step. */
  present: number | false;
  done: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const now = present === number;
  return (
    <li
      aria-current={now ? 'step' : undefined}
      className={`min-w-0 rounded-card border bg-card p-4 [--ground:var(--color-card)] ${now ? 'border-line-control' : 'border-border'}`}
    >
      <section aria-labelledby={id} className="flex min-w-0 flex-col items-start gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={id} className="font-semibold wrap-anywhere">
            {t('page.start.step', { number, title })}
          </h2>
          {now && <State tone="info">{t('page.start.now')}</State>}
          <p role="status">{done && <State tone="success">{t('page.start.done')}</State>}</p>
        </div>
        <InCard value={true}>{children}</InCard>
      </section>
    </li>
  );
}

/** What a step shows while the servers have not said how it stands: nothing is offered then. */
export function Asking({
  query,
}: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
}) {
  const { t, i18n } = useTranslation();
  if (!query.error) {
    return (
      <p role="status" className="text-text-muted">
        {t('common.loading')}
      </p>
    );
  }
  return (
    <ErrorState
      error={shown(i18n, query.error)}
      onRetry={() => void query.refetch()}
      retrying={query.isFetching}
      labels={errorLabels(t)}
    />
  );
}
