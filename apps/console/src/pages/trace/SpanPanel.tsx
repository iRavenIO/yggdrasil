import type { TFunction } from 'i18next';
// The chosen span, in tabs.
import { Button, Conversation, ErrorState, JsonView, Tabs } from '@iraven/odin-ui';
import type { MediaViewProps } from '@iraven/odin-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { errorLabels, shown } from '../../api/errors';
import { useRules } from '../../api/hooks/huginn';
import { mediaTicket, useTrace } from '../../api/hooks/saga';
import type { Score, Span } from '../../api/hooks/saga';
import { dollars } from '../meter/amounts';
import { TraceScores } from '../quality/TraceScores';
import { contentState } from './content';
import { when } from '../traces/common';
import { useMember } from '../../auth/useMember';
import { duration, seconds } from '../../shell/duration';
import { useNameOf } from '../../shell/useNameOf';
import { msOf } from './sentence';

const muted = 'text-small text-text-muted wrap-anywhere';

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid min-w-0 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-small">
      {rows
        .filter(([, value]) => value !== '' && value !== undefined && value !== null)
        .map(([name, value], index) => (
          <div key={index} className="contents">
            <dt className="text-text-muted">{name}</dt>
            <dd className="min-w-0 wrap-anywhere">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
    </dl>
  );
}

const MAX = 50;
const field = (value: unknown, name: string): string => {
  if (typeof value !== 'object' || value === null) return '';
  const found: unknown = Object.entries(value).find(([key]) => key === name)?.[1];
  return typeof found === 'string' || typeof found === 'number' ? String(found) : '';
};

/** Who or what it is, and its id beside it; the id alone where the name may not be read. */
function Named({ id, name }: { id: string; name: string | undefined }) {
  if (!name || name === id) return <span className="font-mono">{id}</span>;
  return (
    <>
      {name} <span className="ms-1 font-mono text-text-muted">{id}</span>
    </>
  );
}

function Route({ span }: { span: Span }) {
  const member = useMember();
  const names = useNameOf([
    ...[span.provider, span.route, span.model],
    ...(span.tries ?? [])
      .slice(0, MAX)
      .flatMap((one) => [field(one, 'model'), field(one, 'provider'), field(one, 'route')]),
  ]);
  const rules = useRules(member.can('huginn.catalog.read') && !!span.rule);
  const named = (id: string) => {
    const name = names.name(id);
    return id && (name ? <Named id={id} name={name} /> : id);
  };
  const rule = rules.data?.find((one) => one.id === span.rule)?.title;
  return <RouteFacts span={span} named={named} ruleName={rule} />;
}

/** The way of a call. What has a name is written by the caller, so that a page without a session can show it too. */
export function RouteFacts(props: {
  span: Span;
  named: (id: string) => ReactNode;
  ruleName?: string | undefined;
}) {
  const { span, named, ruleName } = props;
  const { t } = useTranslation();
  const tries = span.tries ?? [];
  const guards = span.guards ?? [];
  // Waiting and the gateway's own work: what is left of the call when the tries are taken away.
  const between = span.ms - tries.reduce<number>((sum, one) => sum + msOf(one), 0);
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Facts
        rows={[
          [t('page.trace.asked'), span.model_name],
          [t('page.trace.model'), named(span.model)],
          [t('page.trace.provider'), named(span.provider)],
          [t('page.trace.route'), named(span.route)],
          [
            t('page.trace.door'),
            span.door && (
              <Named
                id={span.door}
                name={t(`page.models.door.${span.door}`, { defaultValue: span.door })}
              />
            ),
          ],
          [t('page.trace.rule'), span.rule && <Named id={span.rule} name={ruleName} />],
          [t('page.trace.policy'), span.policy],
          [t('page.trace.cache'), t(span.cached ? 'page.trace.cacheHit' : 'page.trace.cacheMiss')],
          [t('page.trace.code'), span.code],
        ]}
      />
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="font-medium">{t('page.trace.tries')}</h3>
        {tries.length === 0 && <p className={muted}>{t('page.trace.noTries')}</p>}
        {tries.length > 1 && between > 0 && (
          <p className={muted}>{t('page.trace.between', { took: duration(t, between) })}</p>
        )}
        <ol className="flex min-w-0 flex-col gap-2 empty:hidden">
          {tries.slice(0, MAX).map((one, index) => (
            <li key={index} className="rounded-row border border-border p-2">
              <Facts
                rows={[
                  [t('page.trace.model'), named(field(one, 'model'))],
                  [t('page.trace.provider'), named(field(one, 'provider'))],
                  [t('page.trace.route'), named(field(one, 'route'))],
                  [t('page.trace.status'), field(one, 'status')],
                  [t('page.trace.why'), field(one, 'error')],
                  [t('page.trace.took'), duration(t, Number(field(one, 'ms')))],
                ]}
              />
            </li>
          ))}
        </ol>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="font-medium">{t('page.trace.guards')}</h3>
        {guards.length === 0 ? (
          <p className={muted}>{t('page.trace.noGuards')}</p>
        ) : (
          <JsonView value={guards} labels={jsonLabels(t, t('page.trace.guards'))} />
        )}
      </div>
    </div>
  );
}

export function Numbers({ span }: { span: Span }) {
  const { t, i18n } = useTranslation();
  const tooLarge = t('page.meter.tooLarge');
  const pairs = (of: Record<string, string>) => Object.entries(of).slice(0, MAX);
  return (
    <Facts
      rows={[
        ...Object.entries(span.usage)
          .filter(([, value]) => value !== 0)
          .map(([name, value]): [string, ReactNode] => [
            t(`page.trace.unit.${name}`, name),
            typeof value === 'number' ? value.toLocaleString(i18n.language) : value,
          ]),
        [t('page.trace.cost'), dollars(span.credits, tooLarge)],
        [t('page.trace.guardCost'), dollars(span.guard_credits, tooLarge)],
        [t('page.trace.startedAt'), when(t, span.at)],
        [t('page.trace.took'), seconds(t, span.ms)],
        [t('page.trace.firstByte'), seconds(t, span.first_ms)],
        ...pairs(span.tags).map(([name, value]): [string, ReactNode] => [
          t('page.trace.tag', { name }),
          value,
        ]),
        ...pairs(span.meta).map(([name, value]): [string, ReactNode] => [name, value]),
      ]}
    />
  );
}

export const jsonLabels = (t: (key: string) => string, name: string) => ({
  name,
  cut: t('page.trace.partShown'),
});

/** Why a side or a file of a span is not whole. */
function cutNote(t: TFunction, side: string) {
  if (side === 'input') return t('page.trace.cut.input');
  if (side === 'output') return t('page.trace.cut.output');
  if (side === 'unreadable:input') return t('page.trace.cut.unreadableInput');
  if (side === 'unreadable:output') return t('page.trace.cut.unreadableOutput');
  if (side === 'media:memory') return t('page.trace.cut.memory');
  return t('page.trace.cut.media', { reason: side.slice(6, 40) });
}

/** The content of a span, or why it is not there. The page of a session uses it too. */
export function Content(props: {
  trace: string;
  span: Span;
  from?: number;
  /** Where a file is had from. A shared page has its own. */
  ticket?: MediaViewProps['ticket'];
  /** False where one span cannot be read by itself: there is then nothing to press. */
  alone?: boolean;
}) {
  const { trace, span, from = 0, ticket = mediaTicket, alone = true } = props;
  const { t, i18n } = useTranslation();
  const state = contentState(span, Date.now());
  const note = (text: string) => (
    <p role="status" className={muted}>
      {text}
    </p>
  );
  if (state === 'facts') return note(t('page.trace.onlyFacts'));
  if (state === 'ended') return note(t('page.trace.ended', { at: when(t, span.content_until) }));
  if (state === 'leftOut')
    return alone ? <LeftOut trace={trace} span={span} /> : note(t('page.trace.leftOut'));
  const role = (name: string) =>
    i18n.exists(`page.trace.role.${name}`) ? t(`page.trace.role.${name}`) : name;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {(span.cut ?? []).map((side) => (
        <div key={side}>{note(cutNote(t, side))}</div>
      ))}
      <Conversation
        door={span.door}
        input={span.input ?? ''}
        output={span.output ?? ''}
        media={span.media ?? []}
        from={from}
        ticket={ticket}
        jsonLabels={jsonLabels(t, 'JSON')}
        mediaLabels={{
          image: t('page.trace.media.image'),
          audio: t('page.trace.media.audio'),
          video: t('page.trace.media.video'),
          download: t('page.trace.media.download'),
          show: t('page.trace.media.show'),
          play: t('page.trace.media.play'),
          loading: t('common.loading'),
          missing: t('page.trace.media.missing'),
        }}
        labels={{
          role,
          raw: t('page.trace.raw'),
          input: t('page.trace.input'),
          output: t('page.trace.output'),
          call: (name) => t('page.trace.toolCall', { name }),
          result: t('page.trace.toolResult'),
          failed: t('page.trace.failed'),
          thinking: t('page.trace.thinking'),
          refusal: t('page.trace.refusal'),
          address: t('page.trace.address'),
          inline: (type) => t('page.trace.inline', { type }),
          files: t('page.trace.files'),
          more: t('page.trace.more'),
          cut: t('page.trace.partShown'),
          empty: t(span.withheld ? 'page.trace.withheld' : 'page.trace.noContent'),
          earlier: (count) => t('page.sessions.earlier', { count }),
        }}
      />
    </div>
  );
}

/** A span whose content did not fit the answer is read by itself, when the person asks. */
function LeftOut({ trace, span }: { trace: string; span: Span }) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState(false);
  if (asked) return <Loaded trace={trace} span={span} />;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <p role="status" className={muted}>
        {t('page.trace.leftOut')}
      </p>
      <Button onClick={() => setAsked(true)}>{t('page.trace.load')}</Button>
    </div>
  );
}

function Loaded({ trace, span }: { trace: string; span: Span }) {
  const { t, i18n } = useTranslation();
  const one = useTrace(trace, true, span.span);
  const found = one.data?.spans.find((other) => other.span === span.span);
  if (one.error) {
    return (
      <ErrorState
        error={shown(i18n, one.error)}
        onRetry={() => void one.refetch()}
        labels={errorLabels(t)}
      />
    );
  }
  if (!found)
    return (
      <p role="status" className={muted}>
        {t('common.loading')}
      </p>
    );
  // Asked alone and still not there: there is nothing more to load.
  if (found.content_left_out) return <p className={muted}>{t('page.trace.leftOut')}</p>;
  return <Content trace={trace} span={found} />;
}

export interface SpanPanelProps {
  trace: string;
  span: Span;
  scores: Score[];
  /** The member may read content, and the answer holds it. */
  content: boolean;
}

export function SpanPanel({ trace, span, scores, content }: SpanPanelProps) {
  const { t } = useTranslation();
  const own = scores.filter((score) => !score.span || score.span === span.span);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Whole here, where the row of the step cuts it. */}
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
                  content: <Content trace={trace} span={span} />,
                },
              ]
            : []),
          { id: 'route', label: t('page.trace.routeTab'), content: <Route span={span} /> },
          { id: 'numbers', label: t('page.trace.numbers'), content: <Numbers span={span} /> },
          {
            id: 'scores',
            label: t('page.trace.scores'),
            content: <TraceScores trace={trace} span={span.span} scores={own} />,
          },
          ...(content
            ? [
                {
                  id: 'raw',
                  label: t('page.trace.rawTab'),
                  content: <JsonView value={span} labels={jsonLabels(t, t('page.trace.rawTab'))} />,
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
