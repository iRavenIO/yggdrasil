import { Button, Field, Input } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { testProvider } from '../../api/hooks/huginn';
import { Refusal, useFieldError } from './common';
import { duration } from '../../shell/duration';

/** How long to wait, when the service said it. */
function seconds(error: unknown): number | undefined {
  if (!(error instanceof ApiError) || error.code !== 'rate_limited') return undefined;
  const details = error.details;
  if (typeof details !== 'object' || details === null || !('retry_after' in details)) return;
  const value = Number(details.retry_after);
  return Number.isFinite(value) ? Math.ceil(value) : undefined;
}

/** One small real call to a provider, with the model that is asked for. */
export function ProviderTest({
  id,
  routed,
  known,
}: {
  id: string;
  /** The upstream models of its routes, the first one first. */
  routed: string[];
  known: string[];
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState<string>();
  const [result, setResult] = useState<Awaited<ReturnType<typeof testProvider>>>();
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState(false);
  const at = useFieldError(error);
  const upstream = typed ?? routed[0] ?? known[0] ?? '';
  const names = [...new Set([...routed, ...known])];
  const wait = seconds(error);
  const unpriced = error instanceof ApiError && error.code === 'price_missing';

  return (
    <form
      data-stays
      aria-label={t('page.providers.test')}
      className="flex min-w-0 flex-col gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (working) return;
        setWorking(true);
        setError(undefined);
        setResult(undefined);
        testProvider(id, upstream.trim())
          .then(setResult, setError)
          .finally(() => setWorking(false));
      }}
    >
      <h2 className="text-lead font-semibold wrap-anywhere">{t('page.providers.test')}</h2>
      <p className="text-body">{t('page.providers.testText')}</p>
      <Field
        label={t('page.providers.testModel')}
        {...(names.length > 0 && {
          help: t('page.providers.testModels', { names: names.join(', ') }),
        })}
        error={at('upstream_model')}
      >
        <Input value={upstream} onChange={(e) => setTyped(e.target.value)} />
      </Field>
      <span>
        <Button type="submit" loading={working}>
          {t('page.providers.testIt')}
        </Button>
      </span>
      {unpriced && <p className="text-body">{t('page.providers.testNoPrice')}</p>}
      {wait !== undefined && (
        <p className="text-body">{t('page.providers.testLater', { seconds: wait })}</p>
      )}
      <Refusal error={error} />
      {result && (
        <div role="status" className="text-body">
          <p className="font-medium">{t(`page.providers.code_${result.code}`)}</p>
          <p>
            {t('page.providers.testTook', { ms: duration(t, result.duration_ms) })}
            {result.status !== null && (
              <> {t('page.providers.testStatus', { status: result.status })}</>
            )}
          </p>
        </div>
      )}
    </form>
  );
}
