import { locale } from '../../locale';
// The answer of a try of a whole call: the conclusion, what it depends on, and the steps. Names, codes
// and details come from the server and from other people. They are shown as text, never as a link, a
// style or a key.
import { State } from '@iraven/odin-ui';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useGuards, useRules } from '../../api/hooks/huginn';
import type { TriedCall as Answer } from '../../api/hooks/huginn';
import { Quiet } from '../access/common';
import { clock, stamp } from '../../shell/stamp';
import { useNameOf } from '../../shell/useNameOf';
import { dollars } from '../meter/amounts';
import { detectors } from './guard';
import {
  conclude,
  details,
  order,
  perMinute,
  policies,
  reasons,
  refusals,
  results,
  stepsOf,
  subjects,
  undecided,
  windows,
} from './wholeCall';
import type { Known, Step } from './wholeCall';

const number = (n: number) => new Intl.NumberFormat(locale()).format(n);

function useWords() {
  const { t } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.tryCall.${key}`, values ?? {});
  /** Our word for a name of the server, or the name as it came. */
  const word = (known: readonly string[], prefix: string, name: string) =>
    known.includes(name) ? w(`${prefix}.${name}`) : name;
  return {
    t,
    w,
    word,
    step: (name: string) => word(order, 'step', name),
    /** Why the caller would be refused, or the server's own words. */
    refusal: ({ code, message, details: said }: NonNullable<Answer['error']>) => {
      if (code === 'invalid_request' && said['field'] === 'path') return w('refusal.path');
      return refusals.includes(code) ? w(`refusal.${code}`) : message;
    },
    detector: (name: string) =>
      detectors.some((one) => one === name) ? t(`page.guards.detector_${name}`) : name,
  };
}

/** The conclusion, for the live region. It never says "allowed" or "refused" without its condition. */
export function Says({ answer, known }: { answer: Answer; known: Known }) {
  const { w, step, refusal } = useWords();
  const { says, at } = conclude(answer);
  const { error } = answer;
  if (known.expired) {
    // The try does not see this, so no word of its outcome may stand here as that of a real call.
    return (
      <>
        <p className="text-lead font-semibold">{w('expired')}</p>
        <p>{w('expiredSteps')}</p>
      </>
    );
  }
  return (
    <>
      <p className="text-lead font-semibold wrap-anywhere">
        {w(says)}
        {says === 'newer' && (
          <>
            {' '}
            <bdi>{answer.outcome}</bdi>
          </>
        )}
      </p>
      {says === 'allowed' && (
        <p>
          {w(answer.cache === 'off' ? 'allowedProvider' : 'allowedCache')}
          {answer.guards.output.length > 0 && ` ${w('allowedOutput')}`}
        </p>
      )}
      {says === 'unknown' && (
        <p>{at ? w('unknownRefused', { step: step(at) }) : w('unknownOpen')}</p>
      )}
      {says === 'refused' && (
        <p className="wrap-anywhere">
          {error && refusals.includes(error.code) && `${refusal(error)} `}
          {at && w('refusedAt', { step: step(at) })}
        </p>
      )}
      {known.taken && <p>{w(`taken_${known.taken}`)}</p>}
    </>
  );
}

/** What was not run, and the steps in the order of the server. */
export function Evidence({ answer, known, at }: { answer: Answer; known: Known; at: string }) {
  const { t, w } = useWords();
  const { says } = conclude(answer);
  const depends = useId();
  const list = useId();
  return (
    <>
      {answer.depends_on.length > 0 && (
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={depends} className="font-semibold">
            {w(says === 'unknown' && !known.expired ? 'decides' : 'notRunTitle')}
          </h3>
          <ul aria-labelledby={depends} className="flex list-disc flex-col gap-1 ps-4">
            {answer.depends_on.map((one: string, index) => (
              <li key={index} className="wrap-anywhere">
                {!undecided.includes(one) ? (
                  <>
                    {w('depends_newer')} <bdi>{one}</bdi>
                  </>
                ) : says === 'refused' && one === 'model_guard' ? (
                  w('dependsBefore_model_guard')
                ) : (
                  w(`depends_${one}`)
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <h3 id={list} className="font-semibold">
        {w('steps')}
      </h3>
      <ol
        aria-labelledby={list}
        className="flex min-w-0 flex-col divide-y divide-border border-t border-border"
      >
        {stepsOf(answer).map((one, index) => (
          <li key={index} className="min-w-0">
            <Row step={one} number={index + 1} answer={answer} known={known} />
          </li>
        ))}
      </ol>
      <p className="text-small text-text-muted">
        {w('triedAt', { time: stamp(t, at), version: answer.version })}
      </p>
    </>
  );
}

const tone: Partial<Record<Step['state'], 'danger' | 'warning' | 'success'>> = {
  passed: 'success',
  refused: 'danger',
  maybeRefused: 'warning',
  partly: 'warning',
  notLooked: 'warning',
  newer: 'warning',
};

interface RowProps {
  step: Step;
  number: number;
  answer: Answer;
  known: Known;
}

function Row({ step, number: place, answer, known }: RowProps) {
  const { w, step: name } = useWords();
  const { at } = conclude(answer);
  const { why } = step;
  // Of the caller the try took something for granted, or did not see that the key has expired.
  const unsure = step.step === 'access' && (known.expired || known.taken);
  const state = unsure && step.state === 'passed' ? 'partly' : step.state;
  const head = (
    <>
      <h3 className="inline font-semibold">
        {w('place', { n: place })} <bdi>{name(step.step)}</bdi>
      </h3>{' '}
      <span className="ms-1">
        {tone[state] ? (
          <State tone={tone[state]}>
            {state === 'newer' ? <bdi>{step.result}</bdi> : w(`state.${state}`)}
          </State>
        ) : (
          <Quiet>{w(`state.${state}`)}</Quiet>
        )}
      </span>
    </>
  );
  if (state === 'notRun') {
    return (
      <div className="py-3 wrap-anywhere">
        {head}
        <p className="text-text-muted">
          {why === 'ended' ? w('why_ended', { step: name(at ?? '') }) : w(`why_${why ?? 'unsaid'}`)}
        </p>
      </div>
    );
  }
  const refused = state === 'refused' || state === 'maybeRefused';
  return (
    <details open>
      <summary className="min-h-control cursor-pointer py-3 wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {head}
      </summary>
      <div className="flex min-w-0 flex-col gap-2 pb-3 wrap-anywhere">
        {refused && answer.error && <Refusal error={answer.error} />}
        <Content step={step} answer={answer} known={known} />
      </div>
    </details>
  );
}

function Refusal({ error }: { error: NonNullable<Answer['error']> }) {
  const { w, word, detector, refusal } = useWords();
  const guards = useGuards();
  const said = (name: string, value: string | number): ReactNode => {
    const text = String(value);
    switch (name) {
      case 'guard':
        return guards.data?.find((one) => one.id === text)?.title ?? text;
      case 'detector':
        return detector(text);
      case 'subject_kind':
        return word(subjects, 'subject', text);
      case 'limit':
        return word(perMinute, 'limit', text);
      case 'window':
        return word(windows, 'window', text);
      case 'resets_at':
        return clock(text);
      case 'retry_after':
        return typeof value === 'number' ? w('seconds', { n: number(value) }) : text;
      case 'reason':
        // The reason of a rule is a word of its writer, whatever it is called.
        return error.code === 'guard_refused' ? word(reasons, 'reason', text) : text;
      default:
        return text;
    }
  };
  const facts = details.flatMap((name) => {
    const value = Object.hasOwn(error.details, name) ? error.details[name] : undefined;
    return typeof value === 'string' || typeof value === 'number' ? [{ name, value }] : [];
  });
  return (
    <div>
      <p className="font-semibold">
        <bdi>{refusal(error)}</bdi>
      </p>
      <Facts
        of={[
          {
            name: w('gets'),
            value: `${error.status} ${error.code}`,
          },
          ...facts.map(({ name, value }) => ({
            name: `${w(`detail.${name}`)}:`,
            value: said(name, value),
          })),
        ]}
      />
    </div>
  );
}

function Facts({ of }: { of: { name: string; value: ReactNode }[] }) {
  return (
    <dl className="flex min-w-0 flex-col">
      {of.map(({ name, value }, index) => (
        <div key={index} className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-text-muted">{name}</dt>
          <dd className="min-w-0 wrap-anywhere">
            <bdi>{value}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What a step found. That there is nothing is said only by a step that passed. */
function Content({ step, answer, known }: { step: Step; answer: Answer; known: Known }) {
  const { w } = useWords();
  const passed = step.state === 'passed' || step.state === 'partly';
  switch (step.step) {
    case 'access':
      return (
        <>
          {known.expired && <p className="font-semibold text-danger">{w('expiredHere')}</p>}
          {known.taken && <p>{w(`taken_${known.taken}`)}</p>}
          {passed && !known.expired && !known.taken && <p>{w('mayCall')}</p>}
        </>
      );
    case 'read': {
      const { estimate } = answer;
      return (
        estimate && (
          <p>
            {w('estimate', {
              count: estimate.answers,
              n: number(estimate.answers),
              input: number(estimate.input_tokens),
              output: number(estimate.output_tokens),
            })}
          </p>
        )
      );
    }
    case 'limits':
      return <Limits answer={answer} passed={passed} />;
    case 'rules':
      return <RulesOf answer={answer} passed={passed} />;
    case 'wishes':
      return passed && <p>{w('noWishes')}</p>;
    case 'name':
      return (
        answer.name && (
          <Facts
            of={[
              {
                name: `${w(answer.name.id.startsWith('mdl_') ? 'servedByModel' : 'servedBy')}:`,
                value: answer.name.name,
              },
            ]}
          />
        )
      );
    case 'guards':
      return <GuardsOf answer={answer} passed={passed} />;
    case 'cache':
      return <p>{w(answer.cache === 'off' ? 'cacheOff' : 'cachePossible')}</p>;
    case 'chain':
      return <Chain answer={answer} />;
    case 'ceilings':
      return <CeilingsOf answer={answer} passed={passed} />;
    case 'request':
      return passed && <p>{w(step.state === 'partly' ? 'requestAddress' : 'requestMade')}</p>;
    default:
      return null;
  }
}

const Items = ({ children }: { children: ReactNode }) => (
  <ul className="flex min-w-0 list-disc flex-col gap-2 ps-4">{children}</ul>
);
const Title = ({ children }: { children: ReactNode }) => (
  <bdi className="font-semibold">{children}</bdi>
);

function Limits({ answer, passed }: { answer: Answer; passed: boolean }) {
  const { w, word } = useWords();
  if (answer.limits.length === 0) return passed && <p>{w('noLimits')}</p>;
  return (
    <Items>
      {answer.limits.map((one, index) => (
        <li key={index}>
          <Title>{word(subjects, 'subject', one.subject_kind)}</Title>
          {perMinute.map((name) => {
            const most = one[name];
            return (
              most !== null && (
                <span key={name} className="block">
                  {number(most)} {w(`limit.${name}`)}
                </span>
              )
            );
          })}
          {one.stops !== null && (
            <span className="block font-semibold text-danger">
              {w('fullNow')} <bdi>{word(perMinute, 'limit', one.stops)}</bdi>
            </span>
          )}
        </li>
      ))}
    </Items>
  );
}

function RulesOf({ answer, passed }: { answer: Answer; passed: boolean }) {
  const { t, w } = useWords();
  const rules = useRules();
  const { rule } = answer;
  if (answer.rules.length === 0) return passed && <p>{w('noRules')}</p>;
  const { use_name: name, use_policy: policy, refuse } = rule?.then ?? {};
  return (
    <>
      <Items>
        {answer.rules.map((one, index) => (
          <li key={index}>
            <Title>{rules.data?.find((known) => known.id === one.rule)?.title ?? one.rule}</Title>
            <span className="block">
              {one.matched
                ? w('ruleMatched')
                : one.unreadable
                  ? w('ruleUnreadable')
                  : one.failed_condition === undefined
                    ? w('ruleNot')
                    : w('ruleFailed', { n: one.failed_condition + 1 })}
            </span>
          </li>
        ))}
      </Items>
      {!rule && passed && <p>{w('noneMatched')}</p>}
      <Facts
        of={[
          ...(name ? [{ name: `${w('useName')}:`, value: name }] : []),
          ...(policy
            ? [
                {
                  name: `${w('usePolicy')}:`,
                  value: policies.includes(policy) ? t(`page.policy.${policy}`) : policy,
                },
              ]
            : []),
          ...(refuse ? [{ name: `${w('refuseWith')}:`, value: refuse }] : []),
        ]}
      />
    </>
  );
}

function GuardsOf({ answer, passed }: { answer: Answer; passed: boolean }) {
  const { w, word, detector } = useWords();
  const guards = useGuards();
  const title = (id: string) => guards.data?.find((one) => one.id === id)?.title ?? id;
  const { input, output } = answer.guards;
  if (input.length + output.length === 0) return passed && <p>{w('noGuards')}</p>;
  return (
    <>
      <Items>
        {input.map((one, index) => (
          <li key={`in-${index}`}>
            <Title>{title(one.guard)}</Title>
            <span className="block">
              <bdi>{word(results, 'guard', one.result)}</bdi>
            </span>
            {one.found.map(({ detector: by, reason }, place) => (
              <span key={place} className="block text-text-muted">
                {w('foundHere')} {by && <bdi>{detector(by)}</bdi>}
                {by && reason && ', '}
                {reason && <bdi>{word(reasons, 'reason', reason)}</bdi>}
              </span>
            ))}
          </li>
        ))}
        {output.map((one, index) => (
          <li key={`out-${index}`}>
            <Title>{title(one.guard)}</Title>
            <span className="block">{w('guard.output')}</span>
          </li>
        ))}
      </Items>
      {answer.question_changed && <p>{w('questionChanged')}</p>}
    </>
  );
}

function Chain({ answer }: { answer: Answer }) {
  const { w } = useWords();
  const { candidates } = answer;
  const names = useNameOf(candidates.flatMap((one) => [one.provider, one.route]));
  // What decides who is asked, when it was not run.
  const unsure = answer.depends_on.some(
    (one) => one === 'draw' || one === 'provider' || one === 'address',
  );
  if (candidates.length === 0) return null;
  return (
    <ol className="flex min-w-0 list-decimal flex-col gap-2 ps-6">
      {candidates.map((one, index) => (
        <li key={index}>
          <Title>{one.model}</Title> {w('of')} <bdi>{names.said(one.provider)}</bdi>
          {names.name(one.route) && (
            <>
              {' '}
              {w('as')} <bdi>{names.name(one.route)}</bdi>
            </>
          )}
          <span className="block">
            {w('costs', { cost: dollars(one.estimated_credits, w('tooLargeNumber')) })}
          </span>
          {one.first && (
            <span className="block font-semibold">{w(unsure ? 'firstUnsure' : 'first')}</span>
          )}
          {one.budget_full && (
            <span className="block font-semibold text-warning">{w('budgetFull')}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

function CeilingsOf({ answer, passed }: { answer: Answer; passed: boolean }) {
  const { w, word } = useWords();
  const { ceilings } = answer;
  const names = useNameOf(ceilings.map((one) => one.subject_id));
  const amount = (credits: number) => dollars(credits, w('tooLargeNumber'));
  if (ceilings.length === 0) return passed && <p>{w('noCeilings')}</p>;
  return (
    <>
      <p className="text-text-muted">{w('ceilingsOf')}</p>
      <Items>
        {ceilings.map((one, index) => (
          <li key={index}>
            <Title>{word(subjects, 'subject', one.subject_kind)}</Title>
            {one.subject_id && (
              <>
                {' '}
                <bdi>{names.said(one.subject_id)}</bdi>
              </>
            )}{' '}
            {w('limitFor')} <bdi>{word(windows, 'window', one.window)}</bdi>
            <span className="block">
              {w('used', {
                settled: amount(one.settled),
                limit: amount(one.limit_credits),
                held: amount(one.held),
              })}
            </span>
            <span className="block text-text-muted">
              {w('beginsAgain', { time: clock(one.resets_at) })}
            </span>
            {one.stops && (
              <span className="block">
                <State tone="danger">{w('stops')}</State>
              </span>
            )}
          </li>
        ))}
      </Items>
    </>
  );
}
