// Step 3: the trace of the call, as soon as Saga has it.
import { Button, buttonClass } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { useArrived } from './queries';
import { Asking } from './Start';

export function TraceStep({
  call,
  trace,
  main,
}: {
  call: string | undefined;
  trace: ReturnType<typeof useArrived>;
  /** Its button is the main one of the page. */
  main: boolean;
}) {
  const { t } = useTranslation();
  const about = <p className="max-w-(--width-read)">{t('page.start.traceText')}</p>;
  if (call === undefined) return <p>{t('page.start.traceWaits')}</p>;
  if (trace.data === undefined) return <Asking query={trace} />;
  if (trace.data) {
    return (
      <>
        {about}
        <Link
          to={`/traces/${encodeURIComponent(call)}`}
          className={buttonClass(main ? 'primary' : 'secondary')}
        >
          {t('page.start.openTrace')}
        </Link>
      </>
    );
  }
  return (
    <>
      {about}
      <p role="status">{t(trace.tried ? 'page.start.traceNone' : 'page.start.traceSoon')}</p>
      {trace.tried && (
        <Button loading={trace.isFetching} onClick={() => void trace.refetch()}>
          {t('page.start.lookAgain')}
        </Button>
      )}
    </>
  );
}
