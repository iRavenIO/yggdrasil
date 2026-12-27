// What stands on top of a trace: a sentence, when something is to be said, and the path of one call.
import { buttonClass, Card, Notice, NoticeList, Path, State } from '@iraven/odin-ui';
import type { i18n, TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useGuards, useRules } from '../../api/hooks/huginn';
import type { Span, Tree } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { duration } from '../../shell/duration';
import { noteOf } from './notes';
import { drawnState, foundBy, pathOfCall } from './path';
import { sentenceOf } from './sentence';
import type { Sentence } from './sentence';

export function Summary({ tree, span }: { tree: Tree; span: Span | undefined }) {
  return (
    <>
      <Said sentence={sentenceOf(tree.spans, tree.trace.ms)} tree={tree} />
      <Stations tree={tree} span={span} />
    </>
  );
}

/** Where to go from a sentence: the guard, the rules, the ceilings or the order of models. */
function nextOf(sentence: Sentence, tree: Tree): { to: string; label: string }[] {
  const code = 'code' in sentence ? sentence.code : '';
  if (code.startsWith('guard_')) {
    const found = tree.spans.flatMap(foundBy).find((one) => one.action === 'refuse');
    return [
      { to: found ? `/guards/${encodeURIComponent(found.guard)}` : '/guards', label: 'guard' },
    ];
  }
  if (code === 'ceiling_reached') return [{ to: '/ceilings', label: 'ceilings' }];
  if (code === 'rule_refused') return [{ to: '/rules', label: 'rules' }];
  if (sentence.rule === 'long') return [];
  return [{ to: '/names', label: 'names' }];
}

function Said({ sentence, tree }: { sentence: Sentence | undefined; tree: Tree }) {
  const { t, i18n } = useTranslation();
  const { isOn } = useMember();
  if (!sentence) return null;
  const { said, reason } = saidOf(t, i18n, sentence);
  // Every next step is a page of Huginn.
  const next = isOn('huginn') ? nextOf(sentence, tree)[0] : undefined;
  return (
    <NoticeList label={t('page.trace.what')}>
      <Notice
        // How it went stands under the name of the trace; only this is said nowhere else.
        state={sentence.rule === 'long' && <State tone="info">{t('page.trace.sign.long')}</State>}
        plain
        title={said}
        text={
          <>
            {reason && <span>{reason} </span>}
            <NotKept spans={tree.spans} />
          </>
        }
        action={
          next && (
            <Link to={next.to} className={`${buttonClass()} shrink-0`}>
              {t(`page.trace.next.${next.label}`)}
            </Link>
          )
        }
      />
    </NoticeList>
  );
}

/** The sentence in words, and why it went so where that is known. */
export function saidOf(t: TFunction, i18n: i18n, sentence: Sentence) {
  if (sentence.rule === 'retried') {
    const { name, tries, ms } = sentence;
    return {
      said: t('page.trace.said.retried', { name, tries, took: duration(t, ms) }),
      reason: '',
    };
  }
  if (sentence.rule === 'long') {
    const took = duration(t, sentence.ms);
    const of = duration(t, sentence.of);
    return { said: t('page.trace.said.long', { name: sentence.name, took, of }), reason: '' };
  }
  const { name, code } = sentence;
  const reason = i18n.exists(`errors.${code}`)
    ? t(`errors.${code}`)
    : code && t('page.trace.said.code', { code });
  return { said: t(`page.trace.said.${sentence.rule}`, { name }), reason };
}

/** A refused call is told without its question; one trace can be told for many of them. */
export function NotKept({ spans }: { spans: Span[] }) {
  const { t } = useTranslation();
  const withheld = spans.find((one) => one.withheld);
  if (!withheld) return null;
  return (
    <>
      <span>{t('page.trace.withheld')}</span>{' '}
      {withheld.stands_for > 1 && (
        <span>{t('page.trace.standsFor', { count: withheld.stands_for })}</span>
      )}
    </>
  );
}

/** The path of the call that is chosen, or of the first call that has one, with the titles read. */
function Stations({ tree, span }: { tree: Tree; span: Span | undefined }) {
  const member = useMember();
  const guarded = tree.spans.some((one) => foundBy(one).length > 0);
  const guards = useGuards(guarded && member.can('huginn.catalog.read'));
  const rules = useRules(member.can('huginn.catalog.read') && tree.spans.some((one) => one.rule));
  return <PathCard spans={tree.spans} span={span} guards={guards.data} rules={rules.data} />;
}

export function PathCard(props: {
  spans: Span[];
  span: Span | undefined;
  guards?: Parameters<typeof noteOf>[2]['guards'] | undefined;
  rules?: Parameters<typeof noteOf>[2]['rules'] | undefined;
}) {
  const { spans, span, guards, rules } = props;
  const { t } = useTranslation();
  const titles = { rules: rules ?? [], guards: guards ?? [] };
  const stageOf = (id: string) => guards?.find((one) => one.id === id)?.stage;
  const passes = (one: Span) => pathOfCall(one, stageOf);
  const shown =
    span && passes(span)
      ? span
      : (spans.find((one) => one.status === 'error' && passes(one)) ?? spans.find(passes));
  const path = shown && passes(shown);
  if (!shown || !path) return null;
  const several = spans.filter(passes).length > 1;
  const label = several ? t('page.trace.pathOf', { name: shown.name }) : t('page.trace.path');
  return (
    <Card title={t('page.trace.path')} of={several ? shown.name : undefined}>
      <Path
        size="large"
        label={label}
        stations={path.stations.map((at) => {
          const note = noteOf(t, shown, titles, at);
          return {
            id: at.station,
            label: t(`page.trace.station.${at.station}`),
            state: drawnState(at),
            words: t(`page.trace.state.${drawnState(at)}`),
            ...(note !== undefined && { note }),
          };
        })}
      />
      {path.unplaced > 0 && (
        <p className="text-small text-text-muted">
          {t('page.trace.unplaced', { count: path.unplaced })}
        </p>
      )}
    </Card>
  );
}
