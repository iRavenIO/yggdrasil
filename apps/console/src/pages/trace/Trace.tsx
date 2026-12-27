// The page of one trace.
import {
  buildTree,
  Card,
  Link,
  PageHeader,
  PanelButton,
  SidePanel,
  Skeleton,
  State,
  TraceTree,
  Button,
} from '@iraven/odin-ui';
import type { SpanNode } from '@iraven/odin-ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useParams, useNavigate } from 'react-router';

import { traceId, useTrace } from '../../api/hooks/saga';
import type { Tree } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { NotFound, PageState } from '../../shell/states';
import { dollars } from '../meter/amounts';
import { Outcome, wentOf } from '../traces/Outcome';
import { hand, hasMessages, messagesOf } from '../playground/draft';
import { Facts, SpanPanel } from './SpanPanel';
import { openingSpan } from './content';
import { Summary } from './Summary';
import { msOf, sentenceOf } from './sentence';
import { leastRole } from '../../permissions';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useNameOf } from '../../shell/useNameOf';
import { duration, seconds } from '../../shell/duration';

const muted = 'text-small text-text-muted wrap-anywhere';

export default function Trace({ title }: { title: string }) {
  const { id = '' } = useParams();
  if (!traceId(id)) return <NotFound />;
  return <Found key={id} id={id} title={title} />;
}

function Found({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const member = useMember();
  const mayRead = member.can('saga.content.read');
  const query = useTrace(id, mayRead);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!query.data && <PageHeader title={title} description={t('page.trace.description')} />}
      <PageState
        query={query}
        isEmpty={(tree) => tree.spans.length === 0}
        empty={{ text: t('page.trace.empty') }}
        what={t('page.trace.notRead')}
        waiting={<Coming />}
      >
        {(tree) => <Shown title={title} tree={tree} mayRead={mayRead} />}
      </PageState>
    </div>
  );
}

/** The spans as a tree for drawing. */
export function rootsOf(spans: Tree['spans']) {
  const nodes = spans.map((span): SpanNode => ({
    span: span.span,
    parent: span.parent,
    kind: span.kind,
    name: span.name,
    at: Date.parse(span.at) || 0,
    ms: span.ms,
    status: span.status === 'error' ? 'error' : 'ok',
    // Every try but the last one failed.
    lost: (span.tries ?? []).slice(0, -1).reduce<number>((sum, one) => sum + msOf(one), 0),
    credits: span.credits,
    children: [],
  }));
  return buildTree(nodes);
}

/** The steps of a trace, as every page of a trace writes them. */
export function Steps(props: {
  roots: SpanNode[];
  selected: string;
  onSelect: (span: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const tooLarge = t('page.meter.tooLarge');
  return (
    <TraceTree
      root={props.roots}
      selected={props.selected}
      onSelect={props.onSelect}
      // One unit, so that the digits stand under each other.
      duration={(ms) => seconds(t, ms)}
      cost={(credits) => dollars(credits, tooLarge)}
      labels={{
        tree: t('page.trace.tree'),
        failed: t('page.trace.failed'),
        empty: t('page.trace.empty'),
        after: (start) => t('page.trace.startsAfter', { start }),
        kind: (name) =>
          i18n.exists(`page.trace.kind.${name}`) ? t(`page.trace.kind.${name}`) : name,
        part: (shown, all) => t('page.trace.part', { shown, all }),
        showAll: t('common.showAll'),
        showFewer: t('common.showFewer'),
      }}
    />
  );
}

/** The path, the steps and the panel, as they will stand. */
function Coming() {
  const { t } = useTranslation();
  return (
    <>
      <Card title={t('page.trace.path')}>
        <Skeleton label={t('common.loading')} />
      </Card>
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 wide:grid-cols-2">
        <Card title={t('page.trace.steps')}>
          <Skeleton label={null} count={8} />
        </Card>
        <Card title={t('page.trace.step')}>
          <Skeleton label={null} count={5} />
        </Card>
      </div>
    </>
  );
}

/** As the list says it: the row of the trace, else what its spans say of a refusal. */
function wentOfTree({ trace, spans }: Tree) {
  if (trace.call) return wentOf(trace);
  const refused = sentenceOf(spans, trace.ms)?.rule === 'refused';
  return refused ? 'refused' : wentOf(trace);
}

function Shown(props: { tree: Tree; mayRead: boolean; title: string }) {
  const { tree, mayRead, title } = props;
  const { t, i18n } = useTranslation();
  const member = useMember();
  const [chosen, setSelected] = useState<string>();
  const [open, setOpen] = useState(false);
  const tooLarge = t('page.meter.tooLarge');
  const readers = leastRole(['saga.content.read']);
  const { roots, byId } = useMemo(() => {
    return {
      roots: rootsOf(tree.spans),
      byId: new Map(tree.spans.map((span) => [span.span, span])),
    };
  }, [tree]);
  // A program's first span often holds nothing, so the page opens on the one that holds the talk.
  const first = roots[0]?.span;
  const opening = useMemo(() => openingSpan(tree.spans, first), [tree, first]);
  const selected = chosen ?? opening;
  const span = byId.get(selected);
  const trace = tree.trace;
  const went = wentOfTree(tree);
  // The words under the name never say other than the card below them.
  const step = sentenceOf(tree.spans, trace.ms)?.rule === 'stepFailed';
  const content = mayRead && tree.content;
  const navigate = useNavigate();
  // The call to try again: the chosen span or else another, first of those that hold messages.
  const calls =
    content && member.isOn('huginn') && member.can('huginn.route.override')
      ? [span, ...tree.spans].filter(
          (one) =>
            one && one.kind !== 'tool' && messagesOf(one.input, one.door).messages.length > 0,
        )
      : [];
  const again = calls.find((one) => hasMessages(one?.input)) ?? calls[0];
  const play = () => {
    hand({ ...messagesOf(again?.input, again?.door), name: again?.model_name ?? '' });
    void navigate('/playground');
  };
  const took = (ms: number) => duration(t, ms);
  const who = useNameOf([trace.user]);
  const session = traceId(trace.session) ? trace.session : '';
  const user =
    /^usr_[A-Za-z0-9]+$/.test(trace.user) && member.can('heimdall.users.read') ? trace.user : '';

  return (
    <>
      <ObjectHeader
        list={{ to: '/traces', label: title }}
        id={trace.trace}
        name={trace.root_name || trace.trace}
        actions={again && <Button onClick={play}>{t('page.trace.playground')}</Button>}
        line={
          <span className="mt-1 flex flex-wrap items-center gap-2">
            {step ? (
              <State tone="warning">{t('page.trace.sign.stepFailed')}</State>
            ) : (
              <Outcome went={went} calls={trace.call?.stands_for ?? 0} />
            )}
            {t('page.trace.line', {
              took: took(trace.ms),
              cost: dollars(trace.credits, tooLarge),
            })}
          </span>
        }
      />
      <Summary tree={tree} span={span} />
      {!content && (
        <p role="note" className={muted}>
          {t('page.trace.noPermission', {
            role: t(`common.role.${readers}`),
          })}
        </p>
      )}
      {tree.truncated && (
        <p role="note" className={muted}>
          {t('page.trace.truncated')}
        </p>
      )}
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
            <SpanPanel
              key={span.span}
              trace={trace.trace}
              span={span}
              scores={tree.scores}
              content={content}
            />
          )
        }
      >
        <Card
          title={t('page.trace.steps')}
          actions={
            <span className="flex items-center gap-3">
              <bdi className="text-small text-text-muted">
                {t('page.trace.whole', { took: took(trace.ms) })}
              </bdi>
              <PanelButton />
            </span>
          }
        >
          <Steps
            roots={roots}
            selected={selected}
            onSelect={(step) => {
              setSelected(step);
              // Where the panel is closed, a chosen step is what one wants to see.
              setOpen(true);
            }}
          />
        </Card>
        <Card title={t('page.trace.about')}>
          <Facts
            rows={[
              [t('page.trace.id'), trace.trace],
              [
                t('page.trace.user'),
                user ? (
                  <Link asChild>
                    <RouterLink to={`/users/${user}`}>{who.said(user)}</RouterLink>
                  </Link>
                ) : (
                  trace.user
                ),
              ],
              [
                t('page.trace.session'),
                session ? (
                  <Link asChild>
                    <RouterLink to={`/sessions/${encodeURIComponent(session)}`}>
                      {session}
                    </RouterLink>
                  </Link>
                ) : (
                  trace.session
                ),
              ],
              [t('page.trace.spans'), trace.spans],
              [t('page.trace.calls'), trace.calls],
              [t('page.trace.errors'), trace.errors],
              [t('page.trace.took'), took(trace.ms)],
              [t('page.trace.unit.input_token'), trace.input_token.toLocaleString(i18n.language)],
              [t('page.trace.unit.output_token'), trace.output_token.toLocaleString(i18n.language)],
              [t('page.trace.cost'), dollars(trace.credits, tooLarge)],
              [t('page.trace.models'), trace.models.slice(0, 20).join(', ')],
              ...Object.entries(trace.tags)
                .slice(0, 20)
                .map(([name, value]): [string, string] => [t('page.trace.tag', { name }), value]),
            ]}
          />
        </Card>
      </SidePanel>
    </>
  );
}
