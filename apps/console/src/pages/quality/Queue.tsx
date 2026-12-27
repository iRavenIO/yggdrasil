// One review queue: how much waits, and the desk where a person looks at one item after the other.
import { Button, Card, PageHeader } from '@iraven/odin-ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ApiError } from '../../api/client';
import {
  finishItem,
  remove,
  skipItem,
  takeNext,
  useConfigs,
  useQueue,
  useRefresh,
} from '../../api/hooks/quality';
import type { ReviewQueue, ScoreConfig, Taken } from '../../api/hooks/quality';
import type { Tree } from '../../api/hooks/saga';
import { leastRole } from '../../permissions';
import { useMember } from '../../auth/useMember';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Empty, Missing, PageState } from '../../shell/states';
import { Caution, Facts, Failure, OnOff } from '../access/common';
import { useAct } from '../access/useAct';
import { talkSpan } from '../trace/content';
import { Content } from '../trace/SpanPanel';
import { Delete, TraceLink, useFilterWords } from './common';
import { QueueForm } from './Review';
import { choices, given, outside, ScoreInput } from './ScoreInput';
import type { Draft } from './ScoreInput';

const rights = ['saga.scores.write', 'saga.content.read'] as const;

export default function Queue({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const queue = useQueue(id);
  const configs = useConfigs();
  const words = useFilterWords();
  const [editing, setEditing] = useState(false);
  if (queue.error instanceof ApiError && queue.error.status === 404) {
    return (
      <Missing
        back="/review"
        title={t('page.quality.review.missing')}
        text={t('page.quality.missingText')}
      />
    );
  }
  const may = rights.every((right) => me.can(right));
  const count = (value: number) => value.toLocaleString(i18n.language);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!queue.data && <PageHeader title={t('nav.review')} />}
      <PageState
        query={queue}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.quality.review.oneNotRead')}
      >
        {(one) => (
          <>
            <ObjectHeader
              list={{ to: '/review', label: t('nav.review') }}
              id={one.id}
              name={one.name}
              line={
                one.sample_percent === 0
                  ? t('page.quality.byHand')
                  : t('page.quality.share', {
                      percent: one.sample_percent,
                      of: words(one.filter),
                    })
              }
              actions={
                me.can('saga.evals.write') && (
                  <>
                    <Button onClick={() => setEditing(true)}>{t('page.catalogue.edit')}</Button>
                    <Delete
                      variant="danger"
                      name={one.name}
                      text={t('page.quality.review.deleteText')}
                      onDelete={() => remove('review-queues', one.id)}
                      onDone={() => void navigate('/review')}
                    />
                  </>
                )
              }
            />
            <Card>
              <Facts
                of={[
                  [t('page.catalogue.state'), <OnOff key="state" on={one.enabled} />],
                  [t('page.quality.items.open'), count(one.items.open)],
                  [t('page.quality.items.done'), count(one.items.done)],
                  [t('page.quality.items.skipped'), count(one.items.skipped)],
                  [
                    t('page.quality.review.scores'),
                    one.configs
                      .map((each) => configs.data?.find((known) => known.id === each)?.name ?? each)
                      .join(', '),
                  ],
                ]}
              />
            </Card>
            {may ? (
              <Desk queue={one} configs={configs} />
            ) : (
              <p role="note" className="text-text-muted">
                {t('page.quality.review.noRight', {
                  role: t(`common.role.${leastRole(rights)}`),
                })}
              </p>
            )}
            {editing && <QueueForm stored={one} onClose={() => setEditing(false)} />}
          </>
        )}
      </PageState>
    </div>
  );
}

type Query = ReturnType<typeof useConfigs>;

/** Takes one item after the other. Nothing is taken before the person begins. */
function Desk({ queue, configs }: { queue: ReviewQueue; configs: Query }) {
  const { t } = useTranslation();
  const refresh = useRefresh();
  const { act, busy, error } = useAct();
  const [taken, setTaken] = useState<Taken>();
  const [none, setNone] = useState(false);
  const next = () =>
    act(async () => {
      const answer = await takeNext(queue.id);
      setTaken(answer);
      setNone(!answer);
      void refresh();
    });
  const wanted = queue.configs.flatMap((id) => configs.data?.find((one) => one.id === id) ?? []);
  // Only with nothing to show: a read that failed since then takes no typed text away.
  if (configs.error && !configs.data) {
    return (
      <div className="flex min-w-0 flex-col items-start gap-2">
        <Failure error={configs.error} />
        <Button onClick={() => void configs.refetch()}>{t('common.retry')}</Button>
      </div>
    );
  }
  if (taken) {
    return (
      <Item
        key={taken.item.id}
        queue={queue.id}
        taken={taken}
        configs={wanted}
        onNext={next}
        failed={error}
        moving={busy}
      />
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Empty
        title={t(none ? 'page.quality.review.allDone' : 'page.quality.review.begin')}
        text={t(none ? 'page.quality.review.allDoneText' : 'page.quality.review.beginText')}
        action={
          <Button
            variant={none ? 'secondary' : 'primary'}
            loading={busy}
            disabled={!configs.data}
            onClick={() => void next().catch(() => {})}
          >
            {t(none ? 'page.quality.review.again' : 'page.quality.review.start')}
          </Button>
        }
      />
      <Failure error={error} />
    </div>
  );
}

/** The span to judge: the one of the item, or the one that holds the talk of the trace. */
function spanOf(tree: Tree, span: string) {
  return span ? tree.spans.find((one) => one.span === span) : talkSpan(tree.spans);
}

/** Where a key belongs to what is typed or opened, and not to the review. */
const typing = (target: EventTarget | null) =>
  target instanceof Element && target.closest('input, textarea, select, [role="dialog"]') !== null;

function Item({
  queue,
  taken: { item, body },
  configs,
  onNext,
  failed,
  moving,
}: {
  queue: string;
  taken: Taken;
  configs: ScoreConfig[];
  onNext: () => Promise<void>;
  /** Why the next item could not be taken. */
  failed: unknown;
  moving: boolean;
}) {
  const { t } = useTranslation();
  const { act, busy, error } = useAct();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [closed, setClosed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const draft = (id: string): Draft => drafts[id] ?? { comment: '' };
  const scores = configs.flatMap((one) => given(one.id, draft(one.id)));
  const wrong = configs.some((one) => outside(one, draft(one.id).value));
  const working = busy || moving;
  const ready = scores.length > 0 && !wrong && !working && !closed;
  // The number keys choose for the first score that has no answer yet.
  const chosen = configs.filter((one) => choices(one).length > 0);
  const active = chosen.find((one) => draft(one.id).value === undefined) ?? chosen.at(-1);

  const close = (work: () => Promise<unknown>) => {
    if (working || closed) return;
    act(async () => {
      await work();
      setClosed(true);
    })
      .then(onNext)
      .catch(() => {});
  };
  const finish = () => {
    if (ready) close(() => finishItem(queue, item.id, scores));
  };
  const skip = () => close(() => skipItem(queue, item.id));

  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
    if (event.key === 'Enter') {
      // On another button or a link Enter does what that says.
      const on =
        event.target instanceof Element ? event.target.closest('button, a, summary') : null;
      if (on && !on.hasAttribute('data-choice')) return;
      event.preventDefault();
      finish();
    } else if (event.key === 's') {
      event.preventDefault();
      // The button, so that a typed comment is asked about here too.
      document.querySelector<HTMLElement>('main form [data-cancel]')?.click();
    } else if (/^[1-9]$/.test(event.key) && active && !working && !closed) {
      const value = choices(active)[Number(event.key) - 1];
      if (value === undefined) return;
      event.preventDefault();
      setDrafts((all) => ({
        ...all,
        [active.id]: { comment: '', ...all[active.id], value },
      }));
    }
  };
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);

  const span = spanOf(body, item.span);
  const lost = error instanceof ApiError && error.code === 'version_conflict';
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_var(--width-field)]">
      <section className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lead font-semibold wrap-anywhere outline-none"
          >
            <bdi>{span?.name || body.trace.root_name || t('page.quality.review.item')}</bdi>
          </h2>
          <p className="text-small text-text-muted">
            {t(item.span ? 'page.quality.review.oneStep' : 'page.quality.review.lastCall')}{' '}
            <TraceLink id={item.trace}>{t('page.quality.review.wholeTrace')}</TraceLink>
          </p>
        </div>
        {span ? (
          <Content trace={item.trace} span={span} />
        ) : (
          <p className="text-text-muted">{t('page.quality.review.noSpan')}</p>
        )}
      </section>
      <form
        noValidate
        aria-label={t('page.quality.review.scores')}
        className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-4 lg:sticky lg:top-4"
        onSubmit={(event) => {
          event.preventDefault();
          finish();
        }}
      >
        {configs.length === 0 && (
          <p className="text-text-muted">{t('page.quality.review.noConfigs')}</p>
        )}
        {configs.map((one) => (
          <ScoreInput
            key={one.id}
            config={one}
            keys={one === active}
            draft={draft(one.id)}
            onChange={(next) => setDrafts((all) => ({ ...all, [one.id]: next }))}
          />
        ))}
        {lost ? (
          <Caution role="alert">{t('page.quality.review.lost')}</Caution>
        ) : (
          <Failure error={error ?? failed} />
        )}
        <div className="flex flex-wrap gap-2">
          {lost || closed ? (
            <Button
              variant="primary"
              loading={moving}
              onClick={() => void onNext().catch(() => {})}
            >
              {t('page.quality.review.next')}
            </Button>
          ) : (
            <>
              <Button type="submit" variant="primary" loading={working} disabled={!ready}>
                {t('page.quality.review.done')}
              </Button>
              <Button data-cancel disabled={working} onClick={skip}>
                {t('page.quality.review.skip')}
              </Button>
            </>
          )}
        </div>
        <p className="text-small text-text-muted">{t('page.quality.review.keys')}</p>
      </form>
    </div>
  );
}
