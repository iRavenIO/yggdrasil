import { Button, CopyButton, ErrorState, Field, Skeleton, State, useFrame } from '@iraven/odin-ui';
import { CircleAlert } from 'lucide-react';
import { cloneElement, createContext, useContext, useId, useState } from 'react';
import type { AriaAttributes, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { errorLabels, shown } from '../../api/errors';
import { isRecord, textOf } from '../../shell/read';

/** One request at a time, with its failure. Nothing that was sent is kept. */
export function useSend() {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<ApiError>();
  // What failed, or was sent last.
  const [last, setLast] = useState('');
  const send = async (action: string, request: () => Promise<void>) => {
    setBusy(action);
    setLast(action);
    setError(undefined);
    try {
      await request();
    } catch (thrown) {
      setError(thrown instanceof ApiError ? thrown : new ApiError(0, 'internal', ''));
    } finally {
      setBusy(undefined);
    }
  };
  return { busy, error, last, send, clear: () => setError(undefined) };
}

/** A detail of an error, when it is a text. */
export function detail(error: ApiError | undefined, name: string): string {
  return isRecord(error?.details) ? textOf(error.details[name]) : '';
}

/** A failure in words, with its code and request id. A refused test says why. */
export function Failure({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t, i18n } = useTranslation();
  const seen = shown(i18n, error);
  const cause = error instanceof ApiError ? detail(error, 'cause') : '';
  const words = `page.install.cause.${cause}`;
  const title = cause ? 'page.install.testFailed' : 'page.install.notDone';
  return (
    <ErrorState
      error={cause && i18n.exists(words) ? { ...seen, message: t(words) } : seen}
      labels={{ ...errorLabels(t), ...(!onRetry && { title: t(title) }) }}
      {...(onRetry && { onRetry })}
    />
  );
}

/** A line in the colour of a failure, always with its sign. */
export function Wrong({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex min-w-0 items-start gap-1 text-small wrap-anywhere text-danger"
    >
      <CircleAlert aria-hidden className="mt-(--space-half) size-3 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** A field whose error stands in the place of its help, with a sign. */
export function Ask({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?: string | undefined;
  error?: string | undefined;
  children: ReactElement<AriaAttributes>;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1 *:max-w-full">
      <Field label={label} help={error ? undefined : help}>
        {error
          ? cloneElement(children, { 'aria-invalid': true, 'aria-describedby': id })
          : children}
      </Field>
      {error && <Wrong id={id}>{error}</Wrong>}
    </div>
  );
}

interface Way {
  back?: (() => void) | undefined;
  next?: (() => void) | undefined;
  done: boolean;
}

/** The steps before and after, for the one row of buttons. There is none outside the installer. */
export const WayOn = createContext<Way | undefined>(undefined);
export const useInInstaller = () => useContext(WayOn) !== undefined;

/**
 * The foot of a step: the way back at the left, the one main action at the right end, at the same
 * place on every step. Only one is solid: what the step does, when it has that (`main`), and else the
 * way on. Outside the installer it is a row of buttons.
 */
export function Actions({ main = false, children }: { main?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const way = useContext(WayOn);
  if (!way) {
    return (
      children && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-md:*:grow">{children}</div>
      )
    );
  }
  const { back, next, done } = way;
  if (!back && !next && !children) return null;
  const words = !main ? 'page.install.next' : done ? 'page.install.keepStep' : 'page.install.later';
  return (
    <div className="sticky bottom-0 -mx-4 mt-auto flex min-w-0 max-w-none! flex-wrap items-center gap-2 border-t border-border bg-background px-4 py-3 md:mx-0 md:px-0 md:py-4">
      {back && (
        <Button variant="quiet" className="-ms-4" onClick={back}>
          {t('page.install.back')}
        </Button>
      )}
      <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
        {next && (
          <Button variant={main ? 'quiet' : 'primary'} onClick={next}>
            {t(words)}
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

/** How something went: a sign with a word, and a sentence. */
export function Told({
  tone,
  word,
  alert = false,
  children,
  more,
}: {
  tone: 'success' | 'warning' | 'info' | 'danger';
  word: string;
  /** It is read out at once. */
  alert?: boolean;
  children: ReactNode;
  /** What stands under the sentence. */
  more?: ReactNode;
}) {
  const frame = useFrame();
  return (
    <div
      role={alert ? 'alert' : 'status'}
      className={`flex min-w-0 flex-col items-start gap-2 ${frame && `p-4 ${frame}`}`}
    >
      <State tone={tone}>{word}</State>
      <p className="max-w-(--width-read) min-w-0 text-body wrap-anywhere text-text-muted">
        {children}
      </p>
      {more}
    </div>
  );
}

/** A test that did not pass, in the same form as one that did. */
export function Refused({ error }: { error: ApiError }) {
  const { t, i18n } = useTranslation();
  const { code, message, requestId } = shown(i18n, error);
  const words = `page.install.cause.${detail(error, 'cause')}`;
  const labels = errorLabels(t);
  const fact = 'font-mono text-code wrap-anywhere text-text';
  return (
    <Told
      tone="danger"
      alert
      word={t('page.install.testFailed')}
      more={
        <>
          <dl className="flex min-w-0 flex-col gap-1 text-small text-text-muted">
            <div className="flex min-w-0 flex-wrap gap-2">
              <dt>{labels.code}</dt>
              <dd className={fact}>{code}</dd>
            </div>
            {requestId && (
              <div className="flex min-w-0 flex-wrap gap-2">
                <dt>{labels.requestId}</dt>
                <dd className={fact}>{requestId}</dd>
              </div>
            )}
          </dl>
          {requestId && (
            <CopyButton
              text={requestId}
              label={labels.copy}
              copied={labels.copied}
              failed={labels.copyFailed}
            />
          )}
        </>
      }
    >
      {i18n.exists(words) ? t(words) : message}
    </Told>
  );
}

/** A test and how it went, under what is tested. */
export function Trial({ button, children }: { button: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div>{button}</div>
      {children}
    </div>
  );
}

/** What was read anew because somebody else changed it. */
export function Changed() {
  const { t } = useTranslation();
  return (
    <Told tone="warning" word={t('page.install.changed')}>
      {t('page.install.conflict')}
    </Told>
  );
}

/** The test passed. The browser measured how long it took. */
export function Passed({ ms }: { ms?: number | undefined }) {
  const { t, i18n } = useTranslation();
  const seconds = Math.max(ms ?? 0, 100) / 1000;
  return (
    <Told tone="success" word={t('page.install.works')}>
      {t('page.install.passed')}{' '}
      {ms !== undefined &&
        t('page.install.took', {
          seconds: seconds.toLocaleString(i18n.language, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
        })}
    </Told>
  );
}

/** Waits for what a step reads; a failure can be tried again. */
export function Loaded({
  queries,
  children,
}: {
  queries: { data: unknown; error: unknown; refetch: () => unknown }[];
  children: () => ReactNode;
}) {
  const { t } = useTranslation();
  const failed = queries.find((query) => query.error);
  if (failed) {
    return (
      <>
        <Failure error={failed.error} onRetry={() => void failed.refetch()} />
        <Actions main />
      </>
    );
  }
  if (queries.some((query) => query.data === undefined)) {
    return (
      <>
        <Skeleton shape="lines" label={t('common.loading')} />
        <Actions main />
      </>
    );
  }
  return <>{children()}</>;
}

export { Button };
