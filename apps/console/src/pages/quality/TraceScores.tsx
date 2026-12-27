// The scores of a trace: what was given and by whom, giving one and taking one back.
import { Button, Link, Select, Field } from '@iraven/odin-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import {
  addToQueue,
  giveScore,
  removeScore,
  useConfigs,
  useQueues,
  useTraceRefresh,
} from '../../api/hooks/quality';
import type { AppScore } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { useNameOf } from '../../shell/useNameOf';
import { Facts, Failure, When } from '../access/common';
import { Delete, Refusal, useSave, useValue } from './common';
import { given, outside, ScoreInput } from './ScoreInput';
import type { Draft } from './ScoreInput';

/** A list is shown up to this bound. */
const MAX = 200;
const sources = ['api', 'user', 'review', 'judge'];

export function TraceScores({
  trace,
  span,
  scores,
}: {
  trace: string;
  span: string;
  scores: AppScore[];
}) {
  const { t } = useTranslation();
  const me = useMember();
  const may = me.can('saga.scores.write');
  const refresh = useTraceRefresh();
  const shown = scores.slice(0, MAX);
  // Only a score of a list may be yes or no, and only its list says so.
  const configs = useConfigs(scores.some((one) => one.config !== ''));
  const say = useValue();
  const valueOf = (one: AppScore) =>
    one.value_text ||
    (configs.data?.find((config) => config.id === one.config)?.type === 'boolean'
      ? say(one.value_number !== 0)
      : say(one.value_number));
  const { said } = useNameOf(shown.map((one) => one.author));
  return (
    <div className="flex min-w-0 flex-col gap-4 text-body">
      {scores.length === 0 && <p className="text-text-muted">{t('page.trace.noScores')}</p>}
      {shown.length > 0 && (
        <ul className="flex min-w-0 flex-col divide-y divide-border">
          {shown.map((one) => (
            <li key={one.id} className="flex min-w-0 flex-col gap-3 py-3 first:pt-0">
              <Facts
                single
                of={[
                  [one.name, <bdi key="value">{valueOf(one)}</bdi>],
                  [
                    t('page.trace.scoreSource'),
                    sources.includes(one.source)
                      ? t(`page.quality.source.${one.source}`)
                      : one.source,
                  ],
                  ...(one.author || one.judge
                    ? [
                        [
                          t('page.trace.scoreBy'),
                          <bdi key="by">{one.author ? said(one.author) : one.judge}</bdi>,
                        ] satisfies [string, ReactNode],
                      ]
                    : []),
                  ...(one.app
                    ? [
                        [t('page.quality.app'), <bdi key="app">{one.app}</bdi>] satisfies [
                          string,
                          ReactNode,
                        ],
                      ]
                    : []),
                  ...(one.comment
                    ? [[t('page.trace.comment'), one.comment] satisfies [string, string]]
                    : []),
                  [t('page.quality.givenAt'), <When key="at" at={one.at} />],
                ]}
              />
              {may && (
                <div>
                  <Delete
                    name={one.name}
                    word={t('common.remove')}
                    text={t('page.quality.removeScore')}
                    onDelete={() => removeScore(one.id, trace)}
                    onDone={() => void refresh()}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {may && <Give trace={trace} span={span} />}
      {may && me.can('saga.content.read') && <ToQueue trace={trace} span={span} />}
    </div>
  );
}

function Give({ trace, span }: { trace: string; span: string }) {
  const { t } = useTranslation();
  const configs = useConfigs();
  const refresh = useTraceRefresh();
  const save = useSave();
  const [chosen, setChosen] = useState('');
  const [draft, setDraft] = useState<Draft>({ comment: '' });
  const [done, setDone] = useState('');
  if (configs.error && !configs.data) {
    return (
      <div className="flex min-w-0 flex-col items-start gap-2">
        <Failure error={configs.error} />
        <Button onClick={() => void configs.refetch()}>{t('common.retry')}</Button>
      </div>
    );
  }
  if (!configs.data) return <p role="status">{t('common.loading')}</p>;
  if (configs.data.length === 0) {
    return (
      <p>
        {t('page.quality.scores.empty')}{' '}
        <Link asChild>
          <RouterLink to="/scores">{t('page.quality.scores.make')}</RouterLink>
        </Link>
      </p>
    );
  }
  const config = configs.data.find((one) => one.id === chosen);
  const scores = config ? given(config.id, draft) : [];
  return (
    <form
      aria-label={t('page.quality.give')}
      noValidate
      className="flex min-w-0 flex-col gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const [score] = scores;
        if (!config || !score || save.busy || outside(config, draft.value)) return;
        setDone('');
        void save
          .run(() => giveScore(trace, span, score))
          .then((ok) => {
            if (!ok) return;
            setDone(t('page.quality.given', { name: config.name }));
            setDraft({ comment: '' });
            void refresh();
          });
      }}
    >
      <Field label={t('page.quality.give')}>
        <Select
          value={chosen}
          onValueChange={(next) => {
            setChosen(next);
            setDraft({ comment: draft.comment });
          }}
          labels={{ placeholder: t('common.choose') }}
          options={configs.data.map((one) => ({ value: one.id, label: one.name }))}
        />
      </Field>
      {config && <ScoreInput config={config} draft={draft} onChange={setDraft} />}
      <Refusal error={save.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          loading={save.busy}
          disabled={!config || scores.length === 0 || outside(config, draft.value)}
        >
          {t('page.quality.giveIt')}
        </Button>
        <span role="status" className="text-text-muted">
          {done}
        </span>
      </div>
    </form>
  );
}

/** Lets others look at this step. Without a queue there is nothing to offer. */
function ToQueue({ trace, span }: { trace: string; span: string }) {
  const { t } = useTranslation();
  const queues = useQueues();
  const save = useSave();
  const [chosen, setChosen] = useState('');
  const [done, setDone] = useState('');
  if (!queues.data?.length) return null;
  const queue = queues.data.find((one) => one.id === chosen);
  return (
    <form
      noValidate
      aria-label={t('page.quality.queueIt')}
      className="flex min-w-0 flex-col gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!queue || save.busy) return;
        setDone('');
        void save
          .run(() => addToQueue(queue.id, trace, span))
          .then((ok) => {
            if (ok) setDone(t('page.quality.queued', { name: queue.name }));
          });
      }}
    >
      <Field label={t('page.quality.queueIt')}>
        <Select
          value={chosen}
          onValueChange={setChosen}
          labels={{ placeholder: t('common.choose') }}
          options={queues.data.map((one) => ({ value: one.id, label: one.name }))}
        />
      </Field>
      <Refusal error={save.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={save.busy} disabled={!queue}>
          {t('page.quality.queueAdd')}
        </Button>
        <span role="status" className="text-text-muted">
          {done}
        </span>
      </div>
    </form>
  );
}
