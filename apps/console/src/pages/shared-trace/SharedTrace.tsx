// The page of a link to one trace. Anybody with the link reads it, so it has
// no session, no menu and no name of a person, and it asks for the link's own two addresses only.
// The token stands after "#", which no browser sends to a server.
import {
  Button,
  Card,
  JsonView,
  PageHeader,
  PanelButton,
  SidePanel,
  Skeleton,
  State,
  Tabs,
} from '@iraven/odin-ui';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import type { components } from '../../api/generated/saga';
import type { Span } from '../../api/hooks/saga';
import { duration } from '../../shell/duration';
import { stamp } from '../../shell/stamp';
import { useTheme } from '../../shell/theme';
import { dollars } from '../meter/amounts';
import { openingSpan } from '../trace/content';
import { sentenceOf } from '../trace/sentence';
import { Content, Facts, jsonLabels, Numbers, RouteFacts } from '../trace/SpanPanel';
import { NotKept, PathCard, saidOf } from '../trace/Summary';
import { rootsOf, Steps } from '../trace/Trace';

type Shared = components['schemas']['SharedTrace'];
type Read = { kind: 'loading' | 'gone' | 'busy' | 'away' } | { kind: 'ready'; tree: Shared };

/** The words of a link that shows nothing, with their heading. */
const WHY = {
  gone: ['page.sharedTrace.goneTitle', 'page.sharedTrace.gone'],
  busy: ['page.sharedTrace.busyTitle', 'page.sharedTrace.busy'],
  away: ['page.sharedTrace.awayTitle', 'page.sharedTrace.away'],
} as const;

const muted = 'text-small text-text-muted wrap-anywhere';
/** A token has one form. Anything else is not asked for, and cannot name another address. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const onHash = (tell: () => void) => {
  window.addEventListener('hashchange', tell);
  return () => window.removeEventListener('hashchange', tell);
};
const hash = () => window.location.hash.slice(1);

async function read(token: string, signal: AbortSignal): Promise<Read> {
  if (!TOKEN.test(token)) return { kind: 'gone' };
  try {
    const answer = await fetch(`/saga/shared/${token}`, {
      signal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (answer.status === 429) return { kind: 'busy' };
    // Every link that does not work is told in the same words, whatever the server said of it.
    if (answer.status >= 400 && answer.status < 500) return { kind: 'gone' };
    if (!answer.ok) return { kind: 'away' };
    const tree: Shared = await answer.json();
    return tree.spans.length ? { kind: 'ready', tree } : { kind: 'gone' };
  } catch {
    return { kind: 'away' };
  }
}

/** A shared span is a span that says nothing of who made it. */
const asSpan = (one: Shared['spans'][number]): Span => ({
  ...one,
  tenant: '',
  trace: '',
  session: '',
  user: '',
  groups: [],
  key: '',
  client: '',
  caller: '',
  written_at: '',
  content_until: '',
  row_until: '',
});

/** What a page that is open to anybody says to a search engine and to the next site. */
function useKeptOut(title: string) {
  useEffect(() => {
    document.title = title;
    for (const [name, content] of [
      ['robots', 'noindex, nofollow, noarchive'],
      ['referrer', 'no-referrer'],
    ] as const) {
      const meta = document.querySelector(`meta[name="${name}"]`) ?? document.createElement('meta');
      meta.setAttribute('name', name);
      meta.setAttribute('content', content);
      document.head.append(meta);
    }
  }, [title]);
}

export default function SharedTrace() {
  const { t } = useTranslation();
  useTheme();
  useKeptOut(t('page.sharedTrace.title'));
  const token = useSyncExternalStore(onHash, hash);
  return (
    <main className="mx-auto flex min-w-0 flex-col gap-4 p-4">
      <Asked key={token} token={token} />
    </main>
  );
}

function Asked({ token }: { token: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<Read>({ kind: 'loading' });
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    void read(token, stop.signal).then((found) => {
      if (!stop.signal.aborted) setState(found);
    });
    return () => stop.abort();
  }, [token, asked]);
  // "Try again" leaves with its state: the keyboard goes on at the heading of what follows.
  useEffect(() => {
    if (!asked) return;
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  }, [asked, state.kind]);

  if (state.kind === 'ready') return <Shown token={token} tree={state.tree} />;
  if (state.kind === 'loading') {
    return (
      <>
        <PageHeader title={t('page.sharedTrace.title')} />
        <Skeleton label={t('common.loading')} count={6} />
      </>
    );
  }
  return (
    <>
      <PageHeader title={t(WHY[state.kind][0])} />
      <p role="alert">{t(WHY[state.kind][1])}</p>
      {state.kind !== 'gone' && (
        <div>
          <Button
            onClick={() => {
              setState({ kind: 'loading' });
              setAsked((n) => n + 1);
            }}
          >
            {t('common.retry')}
          </Button>
        </div>
      )}
    </>
  );
}

function Shown({ token, tree }: { token: string; tree: Shared }) {
  const { t, i18n } = useTranslation();
  const [chosen, setChosen] = useState<string>();
  const [open, setOpen] = useState(false);
  const trace = tree.trace;
  const spans = useMemo(() => tree.spans.map(asSpan), [tree]);
  const roots = useMemo(() => rootsOf(spans), [spans]);
  const byId = useMemo(() => new Map(spans.map((one) => [one.span, one])), [spans]);
  // A program's first span often holds nothing: what was said is shown first.
  const selected = chosen ?? openingSpan(spans, roots[0]?.span);
  const span = byId.get(selected);
  const sentence = sentenceOf(spans, trace.ms);
  const said = sentence && saidOf(t, i18n, sentence);
  const tooLarge = t('page.meter.tooLarge');
  const count = (n: number) => n.toLocaleString(i18n.language);
  return (
    <>
      <PageHeader
        title={trace.root_name || trace.trace}
        description={t('page.sharedTrace.readOnly', { at: stamp(t, tree.expires_at) })}
      />
      <p className="flex flex-wrap items-center gap-2">
        {trace.errors > 0 && <State tone="danger">{t('page.trace.failed')}</State>}
        {t('page.trace.line', {
          took: duration(t, trace.ms),
          cost: dollars(trace.credits, tooLarge),
        })}
      </p>
      {said && (
        <p>
          <bdi>{said.said}</bdi> {said.reason} <NotKept spans={spans} />
        </p>
      )}
      {!tree.content && (
        <p role="note" className={muted}>
          {t('page.sharedTrace.noContent')}
        </p>
      )}
      {tree.truncated && (
        <p role="note" className={muted}>
          {t('page.trace.truncated')}
        </p>
      )}
      <PathCard spans={spans} span={span} />
      <SidePanel
        even
        sheet
        buttonInside
        open={open}
        onOpenChange={setOpen}
        title={t('page.trace.step')}
        labels={{ close: t('common.close') }}
        panel={
          span && (
            <Panel key={span.span} token={token} span={span} tree={tree} content={tree.content} />
          )
        }
      >
        <Card title={t('page.trace.steps')} actions={<PanelButton />}>
          <Steps
            roots={roots}
            selected={selected}
            onSelect={(step) => {
              setChosen(step);
              setOpen(true);
            }}
          />
        </Card>
        <Card title={t('page.trace.about')}>
          <Facts
            rows={[
              [t('page.trace.id'), trace.trace],
              [t('page.trace.spans'), count(trace.spans)],
              [t('page.trace.calls'), count(trace.calls)],
              [t('page.trace.errors'), count(trace.errors)],
              [t('page.trace.took'), duration(t, trace.ms)],
              [t('page.trace.unit.input_token'), count(trace.input_token)],
              [t('page.trace.unit.output_token'), count(trace.output_token)],
              [t('page.trace.cost'), dollars(trace.credits, tooLarge)],
            ]}
          />
        </Card>
      </SidePanel>
    </>
  );
}

function Panel(props: { token: string; tree: Shared; span: Span; content: boolean }) {
  const { token, tree, span, content } = props;
  const { t, i18n } = useTranslation();
  const scores = tree.scores.filter((one) => !one.span || one.span === span.span).slice(0, 50);
  // A file is had from the address of the link itself, and needs no credential.
  const ticket = useCallback(
    (reference: string) => {
      const sha = /^odin-media:\/\/([0-9a-f]{64})\//.exec(reference)?.[1];
      return sha
        ? Promise.resolve({ url: `/saga/shared/${token}/media/${sha}` })
        : Promise.reject(new Error('not a file'));
    },
    [token],
  );
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="font-medium wrap-anywhere">
        <bdi>{span.name}</bdi>
      </p>
      <Tabs
        labels={{ list: t('page.trace.tabs') }}
        tabs={[
          ...(content
            ? [
                {
                  id: 'conversation',
                  label: t('page.trace.conversation'),
                  content: (
                    <Content trace={tree.trace.trace} span={span} ticket={ticket} alone={false} />
                  ),
                },
              ]
            : []),
          {
            id: 'route',
            label: t('page.trace.routeTab'),
            content: <RouteFacts span={span} named={(id) => id} />,
          },
          { id: 'numbers', label: t('page.trace.numbers'), content: <Numbers span={span} /> },
          {
            id: 'scores',
            label: t('page.trace.scores'),
            content: scores.length ? (
              <ul className="flex min-w-0 flex-col gap-2">
                {scores.map((one, index) => (
                  <li key={index} className="rounded-row border border-border p-2">
                    <Facts
                      rows={[
                        [t('page.trace.scoreName'), one.name],
                        [
                          t('page.trace.scoreValue'),
                          one.value_text || one.value_number.toLocaleString(i18n.language),
                        ],
                        [t('page.trace.scoreSource'), one.source],
                        [t('page.trace.comment'), one.comment],
                      ]}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={muted}>{t('page.trace.noScores')}</p>
            ),
          },
          ...(content
            ? [
                {
                  id: 'raw',
                  label: t('page.trace.rawTab'),
                  content: (
                    <JsonView
                      value={tree.spans.find((one) => one.span === span.span)}
                      labels={jsonLabels(t, t('page.trace.rawTab'))}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
