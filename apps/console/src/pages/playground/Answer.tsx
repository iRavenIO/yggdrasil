// The answer of one column: its words as they come, and under them what it cost, how long it took
// and its trace.
import { Button, Link, State } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { ApiError } from '../../api/client';
import { shown } from '../../api/errors';
import { useMember } from '../../auth/useMember';
import { duration } from '../../shell/duration';
import { dollars } from '../meter/amounts';
import { useArrived } from '../start/queries';
import { BrokenOff, useCost } from './calls';
import type { Run } from './calls';

export function Answer({ run, onStop }: { run: Run; onStop: () => void }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const over = run.state !== 'running';
  const cost = useCost(over ? run.call : '', me.id, me.can('huginn.usage.read'));
  // The trace is Saga's: without it there is nothing to link to.
  const trace = useArrived(over && me.can('saga.traces.read') ? run.call || undefined : undefined);
  const said = () => {
    if (run.error instanceof BrokenOff) return t('page.playground.brokeOff');
    if (run.error instanceof ApiError && run.error.code === 'ceiling_reached') {
      return t('page.playground.ceiling');
    }
    return shown(i18n, run.error).message;
  };
  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      <p role="status">
        <State tone={run.state === 'failed' ? 'danger' : run.state === 'done' ? 'success' : 'info'}>
          {t(`page.playground.state.${run.state}`)}
        </State>
      </p>
      {run.state === 'running' && (
        <div>
          <Button onClick={onStop}>{t('page.playground.stop')}</Button>
        </div>
      )}
      {run.text && <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">{run.text}</p>}
      {run.state === 'failed' && (
        <p role="alert" className="text-danger wrap-anywhere">
          {said()}
        </p>
      )}
      {run.cut && (
        <p role="note" className="text-small text-warning">
          {t(run.cut === 'length' ? 'page.playground.limit' : 'page.playground.withheld')}
        </p>
      )}
      {over && cost.lost && (
        <div>
          <Button onClick={cost.again}>{t('page.playground.costAgain')}</Button>
        </div>
      )}
      {run.state === 'stopped' && (
        <p className="text-small text-text-muted">{t('page.playground.stoppedCost')}</p>
      )}
      {over && (
        <p className="flex flex-wrap gap-x-3 text-small text-text-muted">
          {run.call && me.can('huginn.usage.read') && (
            <span>
              {typeof cost.credits === 'number'
                ? t('page.playground.cost', {
                    cost: dollars(cost.credits, t('page.meter.tooLarge')),
                  })
                : t(cost.lost ? 'page.playground.costLost' : 'page.playground.costUnknown')}
            </span>
          )}
          <span>{t('page.playground.took', { took: duration(t, Math.round(run.ms)) })}</span>
          {trace.data === true && (
            <Link asChild>
              <RouterLink to={`/traces/${encodeURIComponent(run.call)}`}>
                {t('page.playground.trace')}
              </RouterLink>
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
