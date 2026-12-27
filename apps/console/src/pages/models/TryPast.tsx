import { locale } from '../../locale';
// A guard or a rule as its form stands, tried on calls that already happened.
// The draft goes into the request and stays in the memory of this part, nowhere else. The answer
// holds counts and ids, and nothing here says more than it proves.
import { Button, Field, Select } from '@iraven/odin-ui';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { ApiError } from '../../api/client';
import { detail, shown } from '../../api/errors';
import { tryPast } from '../../api/hooks/huginn';
import type { PastCalls } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { leastRole } from '../../permissions';
import { clock, stamp } from '../../shell/stamp';
import { useNameOf } from '../../shell/useNameOf';
import { Caution } from '../access/common';
import { ownPress } from '../start/press';
import { AskModel } from './AskModel';
import { detectors } from './guard';
import {
  effects,
  lostAnswer,
  MOST,
  proves,
  reasons,
  retryAt,
  stops,
  unread,
  untried,
} from './pastCalls';

const needed = {
  guard: ['huginn.guards.write', 'saga.content.read'],
  rule: ['huginn.names.write', 'saga.content.read'],
} as const;
const ranges = [2, 7, 31] as const;
const DAY = 86_400_000;

export interface TryPastProps {
  what: 'guard' | 'rule';
  /** The saved one that the draft would replace, with the version it has now. */
  saved?: { id: string; version: number } | undefined;
  /** The draft as the route takes it, without a title. */
  draft: object;
  /** The draft is for chosen names only. The server then counts the traces of those. */
  chosen?: boolean;
  /** What a member should know of this draft before the try. */
  notes: string[];
  /** What this draft's try cannot tell. */
  limits: string[];
  /** The name of the model of a model guard. Its try asks the price first. */
  model?: string | undefined;
  /** False: something is missing, and the form says what. */
  ready: () => boolean;
}

interface Done {
  answer: PastCalls;
  of: string;
  at: string;
  // Those of the draft that was tried, which the form may no longer hold.
  limits: string[];
  chosen: boolean;
  // As it was sent: with a yes, or for the price alone. What the form holds later changes neither.
  paid: boolean;
  price: boolean;
}

type TryBody = Parameters<typeof tryPast>[1];

/** A request, with what it was made of. */
interface Sent {
  body: TryBody;
  of: string;
  days: number;
  /** The most the price named, of a request with a yes. */
  most?: number | undefined;
}

/** The price of a model guard's try, to which a yes can be given. */
interface Offer extends Sent {
  most: number;
  calls: number;
}

export function TryPast(props: TryPastProps) {
  const { what } = props;
  const { t } = useTranslation();
  const me = useMember();
  const heading = useId();
  const may = needed[what].every((one) => me.can(one));
  return (
    <section
      aria-labelledby={heading}
      className="flex min-w-0 flex-col gap-3 border-t border-border pt-4 text-body"
    >
      <h3 id={heading} className="font-semibold">
        {t('page.past.title')}
      </h3>
      {!may ? (
        <p>{t('page.past.needs', { role: t(`common.role.${leastRole(needed[what])}`) })}</p>
      ) : (
        <Try {...props} />
      )}
    </section>
  );
}

function Try(props: TryPastProps) {
  const { what, saved, draft, model, chosen = false, notes, limits, ready } = props;
  const { t } = useTranslation();
  const about = useId();
  const [days, setDays] = useState<(typeof ranges)[number]>(2);
  const [working, setWorking] = useState<'try' | 'ask'>();
  const [done, setDone] = useState<Done>();
  const [failed, setFailed] = useState<{
    error: unknown;
    of: string;
    days: number;
    at: number;
    paid: boolean;
  }>();
  const [offer, setOffer] = useState<Offer>();
  const [asking, setAsking] = useState(false);
  /** A request with a yes that got no answer. Only this one is ever sent again. */
  const [lost, setLost] = useState<Sent>();
  const [halted, setHalted] = useState(false);
  /** The draft that lacked something when the button was pressed, and a count of such presses. */
  const [lacking, setLacking] = useState({ of: '', press: 0 });
  // State is too late against two presses in one turn. It also stops the try when the page is left.
  const running = useRef<AbortController>(undefined);
  useEffect(() => () => running.current?.abort(), []);
  const main = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  // A result holds for this draft against what was saved then.
  const now = JSON.stringify([saved, draft]);
  const current = (one: Sent) => one.of === now && one.days === days;
  // The button that asks stays while the model is asked, so that the focus has its place.
  const offered = offer && (working === 'ask' || current(offer)) ? offer : undefined;

  // A dialog whose offer no longer fits is closed for good, not until the next price.
  if (asking && !(offer && current(offer) && model !== undefined)) setAsking(false);

  const run = async ({ body, of, days: range, most }: Sent) => {
    if (running.current) return;
    const paid = 'ceiling_credits' in body;
    setDone(undefined);
    setFailed(undefined);
    setLost(undefined);
    setHalted(false);
    setLacking({ of: '', press: 0 });
    const mine = new AbortController();
    running.current = mine;
    setWorking(paid ? 'ask' : 'try');
    try {
      const answer = await tryPast(what, body, mine.signal);
      const price = !paid && model !== undefined && answer.cost !== undefined;
      setDone({ answer, of, at: new Date().toISOString(), limits, chosen, paid, price });
      if (price && answer.cost) {
        setOffer({
          // The calls that were counted are the ones that are asked about.
          body: { ...body, from: answer.from, to: answer.to },
          of,
          days: range,
          most: answer.cost.most_credits,
          calls: answer.not_tried.model_guard ?? 0,
        });
      }
    } catch (error) {
      if (mine.signal.aborted) return;
      setFailed({ error, of, days: range, at: Date.now(), paid });
      if (paid && lostAnswer(error)) setLost({ body, of, days: range, most });
    } finally {
      if (document.activeElement === stop.current) (again.current ?? main.current)?.focus();
      running.current = undefined;
      setWorking(undefined);
    }
  };

  const send = () => {
    if (running.current) return;
    if (!ready()) {
      setLacking(({ press }) => ({ of: now, press: press + 1 }));
      return;
    }
    setOffer(undefined);
    const to = Date.now();
    void run({
      of: now,
      days,
      body: {
        [what]: draft,
        limit: MOST,
        ...(saved && { id: saved.id }),
        // The usual range is left to the clock of the server.
        ...(days !== 2 && {
          from: new Date(to - days * DAY).toISOString(),
          to: new Date(to).toISOString(),
        }),
      },
    });
  };

  const agree = (ceiling: number) => {
    setAsking(false);
    if (!offer || !current(offer)) return;
    // Each yes has its own mark.
    const body = { ...offer.body, ceiling_credits: ceiling, confirmation: crypto.randomUUID() };
    void run({ ...offer, body });
  };

  const halt = () => {
    (again.current ?? main.current)?.focus();
    setHalted(true);
    running.current?.abort();
  };

  // What the server did not take of a draft or of a range is no longer true once that is another.
  const same = failed?.of === now && failed.days === days;
  const refused =
    failed && (same || codeOf(failed.error) !== 'invalid_request') ? failed : undefined;

  return (
    <>
      <p id={about}>{t('page.past.about')}</p>
      {model !== undefined && <p>{t('page.past.model.first')}</p>}
      <details className="text-text-muted">
        <summary className="w-fit cursor-pointer font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          {t('page.past.how')}
        </summary>
        <p className="pt-2">{t('page.past.howText', { most: MOST })}</p>
      </details>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      <Field label={t('page.past.range')}>
        <Select
          value={String(days)}
          onValueChange={(next) => setDays(ranges.find((one) => String(one) === next) ?? 2)}
          options={ranges.map((count) => ({
            value: String(count),
            label: t('page.past.days', { count }),
          }))}
        />
      </Field>
      <span>
        <Button
          ref={main}
          aria-describedby={about}
          loading={working === 'try'}
          disabled={working === 'ask'}
          labels={{ loading: t('common.loading') }}
          {...ownPress(send)}
        >
          {t(`page.past.try_${what}`)}
        </Button>
      </span>
      {lacking.of === now && (
        // Each press makes it new, or the second one would not be read out.
        <p key={lacking.press} role="alert" className="text-danger">
          {t('page.past.missing')}
        </p>
      )}
      {refused && <Refused error={refused.error} at={refused.at} paid={refused.paid} />}
      {lost && current(lost) && (
        <div className="flex min-w-0 flex-col items-start gap-2">
          <p>{t('page.past.model.lost')}</p>
          <Button
            {...ownPress(() => {
              again.current?.focus();
              void run(lost);
            })}
          >
            {lost.most === 0
              ? t('page.past.model.resendFree')
              : t('page.past.model.resend', {
                  count: lost.body.ceiling_credits ?? 0,
                  n: number(lost.body.ceiling_credits ?? 0),
                })}
          </Button>
        </div>
      )}
      {/* Not in the live region: that is read out as a whole, and the result is not a new one. */}
      {done && done.of !== now && <Caution>{t('page.past.old')}</Caution>}
      {/* It stands here before there is something to say, or it would not be read out. */}
      <div role="status" className="flex min-w-0 flex-col gap-2">
        {working && <p>{t(working === 'ask' ? 'page.past.model.asking' : 'page.past.trying')}</p>}
        {halted && <p>{t(offer ? 'page.past.model.halted' : 'page.past.model.haltedPrice')}</p>}
        {done &&
          (done.price ? <Price answer={done.answer} /> : <Says what={what} answer={done.answer} />)}
        {done?.paid && <Spent answer={done.answer} />}
      </div>
      {working && model !== undefined && (
        <span>
          <Button ref={stop} {...ownPress(halt)}>
            {t('page.past.model.stop')}
          </Button>
        </span>
      )}
      {offered && offered.calls > 0 && (
        <span>
          <Button
            ref={again}
            variant="primary"
            loading={working === 'ask'}
            labels={{ loading: t('common.loading') }}
            {...ownPress(() => {
              if (!running.current) setAsking(true);
            })}
          >
            {t('page.past.model.open')}
          </Button>
        </span>
      )}
      {asking && offer && current(offer) && model !== undefined && (
        <AskModel
          name={model}
          calls={offer.calls}
          most={offer.most}
          onYes={agree}
          onClose={() => setAsking(false)}
        />
      )}
      {done && <Evidence what={what} done={done} />}
    </>
  );
}

/** What a yes would cost. Nothing is spent when this stands here. */
function Price({ answer }: { answer: PastCalls }) {
  const { t } = useTranslation();
  const calls = answer.not_tried.model_guard ?? 0;
  const most = answer.cost?.most_credits ?? 0;
  return (
    <>
      <p className="text-lead font-semibold wrap-anywhere">
        {calls > 0
          ? t('page.past.model.found', {
              count: Math.min(calls, MOST),
              n: number(Math.min(calls, MOST)),
            })
          : t('page.past.model.noCalls')}
      </p>
      {calls > MOST && (
        <p>{t('page.past.model.bound', { found: number(calls), most: number(MOST) })}</p>
      )}
      {calls > 0 && (
        <p>
          {most === 0
            ? t('page.past.model.free')
            : t('page.past.model.most', { count: most, n: number(most) })}
        </p>
      )}
      <p>{t('page.past.model.nothingSpent')}</p>
    </>
  );
}

/** What was judged and what it cost. */
function Spent({ answer }: { answer: PastCalls }) {
  const { t } = useTranslation();
  const { cost, tried } = answer;
  if (!cost) return null;
  return (
    <p className="wrap-anywhere">
      {t('page.past.model.judged', { count: tried, n: number(tried) })}{' '}
      {t('page.past.model.spent', {
        spent: number(cost.spent_credits),
        ceiling: number(cost.ceiling_credits),
        asked: number(cost.asked),
      })}
    </p>
  );
}

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : '');

/** What a refusal says was already spent. */
function costOf(error: unknown) {
  if (!(error instanceof ApiError)) return;
  const { details } = error;
  if (typeof details !== 'object' || details === null || !('cost' in details)) return;
  const cost: unknown = details.cost;
  if (typeof cost !== 'object' || cost === null) return;
  if (!('spent_credits' in cost) || !('asked' in cost)) return;
  const { spent_credits, asked } = cost;
  if (typeof spent_credits !== 'number' || typeof asked !== 'number') return;
  return { spent_credits, asked };
}

/** Why there is no result, in words of the try, with the code and the request id. */
function Refused({ error, at, paid }: { error: unknown; at: number; paid: boolean }) {
  const { t, i18n } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.past.error.${key}`, values ?? {});
  const { code, message, requestId } = shown(i18n, error);
  const words = () => {
    if (!(error instanceof ApiError)) return message;
    const field = detail(error.details, 'field');
    switch (code) {
      case 'forbidden':
        return w('forbidden');
      case 'rate_limited': {
        const again = retryAt(error, at);
        const time =
          again && new Intl.DateTimeFormat(locale(), { timeStyle: 'medium' }).format(again);
        return time ? w('limited', { time }) : w('limitedSoon');
      }
      case 'invalid_request':
        if (field === 'from' && detail(error.details, 'reason') === 'longer_than_kept')
          return w('tooLong');
        if (field.startsWith('config')) return w('config');
        return field ? w('field', { field }) : message;
      case 'idempotency_conflict': {
        const reason = detail(error.details, 'reason');
        return reason === 'in_progress' || reason === 'used' ? w(reason) : message;
      }
      case 'price_missing':
        return w('price');
      case 'model_unavailable':
        return w('model');
      case 'cache_unavailable':
        // Without a yes there was nothing to take.
        return paid ? w('cache') : message;
      case 'queue_unavailable':
        return w('queue');
      case 'store_unavailable':
        return detail(error.details, 'store') === 'trace' ? w('record') : message;
      default:
        return message;
    }
  };
  const cost = paid ? costOf(error) : undefined;
  return (
    <p role="alert" className="text-danger wrap-anywhere">
      {t(requestId ? 'common.failedText' : 'common.failedTextNoId', {
        message: words(),
        code,
        requestId,
      })}
      {cost &&
        cost.asked > 0 &&
        ` ${w('spent', { spent: number(cost.spent_credits), asked: number(cost.asked) })}`}
      {!cost && paid && code === 'internal_error' && ` ${w('paid')}`}
    </p>
  );
}

const number = (n: number) => new Intl.NumberFormat(locale()).format(n);

/** The conclusion, with its reserve in the same breath. */
function Says({ what, answer }: { what: 'guard' | 'rule'; answer: PastCalls }) {
  const { t } = useTranslation();
  const { says, whole, hits } = proves(answer);
  const found = says === 'none' && whole ? 'all' : says;
  const values = { count: answer.tried, n: number(answer.tried), hits: number(hits) };
  return (
    <>
      <p className="text-lead font-semibold wrap-anywhere">
        {says === 'empty' || says === 'nothing'
          ? t(`page.past.${says}`)
          : t(`page.past.${found}_${what}`, values)}
      </p>
      {!whole && (says === 'some' || says === 'none') && (
        <Caution>{t(says === 'some' ? 'page.past.mayBeMore' : 'page.past.notProved')}</Caution>
      )}
    </>
  );
}

/** What stands behind the conclusion: the figures, what the try cannot show, and the calls. */
function Evidence({ what, done }: { what: 'guard' | 'rule'; done: Done }) {
  const { t } = useTranslation();
  const { answer, at, limits, chosen, price } = done;
  const { more, hits } = proves(answer);
  const w = (key: string, values?: Record<string, unknown>) => t(`page.past.${key}`, values ?? {});
  /** The words for a name of the server, or the name as it came. */
  const word = (list: readonly string[], prefix: string, name: string) =>
    list.includes(name) ? w(`${prefix}_${name}`) : name;
  const counted = (counts: object) =>
    Object.entries(counts).filter(
      (one): one is [string, number] => typeof one[1] === 'number' && one[1] > 0,
    );
  const left = (known: string[], prefix: string, counts: object) =>
    counted(counts).map(([reason, count]) =>
      w(`${prefix}_${known.includes(reason) ? reason : 'unknown'}`, {
        count,
        n: number(count),
        reason,
      }),
    );
  // With chosen names the server counts the traces of those, or all when they are too many for its filter.
  const has = w(chosen ? 'inChosen' : 'inRange', {
    count: answer.in_range,
    n: number(answer.in_range),
  });
  const would = counted(answer.would);
  const stopped: string | null = answer.stopped;
  const cannot = [
    ...left(untried, 'untried', {
      ...answer.not_tried,
      // The price says that of these calls itself.
      ...(price && { model_guard: 0 }),
    }),
    ...left(unread, 'unread', answer.traces_not_read),
    ...(stopped
      ? [
          w(stops.includes(stopped) ? `stopped_${stopped}` : 'stopped_unknown', {
            why: stopped,
          }),
        ]
      : []),
    ...(more > 0 ? [w('notReached', { count: more, n: number(more), most: MOST })] : []),
    ...(answer.already_masked > 0
      ? [w('masked', { count: answer.already_masked, n: number(answer.already_masked) })]
      : []),
    ...limits,
  ];

  return (
    <>
      {would.length > 0 && (
        <div role="group" aria-label={w('figures')}>
          <dl className="grid min-w-0 grid-cols-2 gap-2">
            {would.map(([effect, count]) => (
              <div key={effect} className="flex min-w-0 flex-col">
                <dt className="text-small text-text-muted wrap-anywhere">
                  <bdi>{word(effects, 'effect', effect)}</bdi>
                </dt>
                <dd className="text-lead font-semibold wrap-anywhere">
                  <bdi>{number(count)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          {answer.would.change > 0 && <p className="text-small">{w('changeMeans')}</p>}
        </div>
      )}
      <Limits title={w('cannot')} lines={cannot} />
      <Touched touched={answer.touched} />
      {answer.calls.length > 0 && (
        <>
          <p>
            {answer.calls.length < hits &&
              `${w('listed', { shown: number(answer.calls.length), n: number(hits) })} `}
            {w('newTab')}
          </p>
          <div
            role="region"
            aria-label={w('table')}
            tabIndex={0}
            className="max-h-(--height-editor) min-w-0 overflow-auto rounded-row border border-border bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <table aria-label={w('table')} className="w-full table-fixed text-small">
              <thead className="sticky top-0 bg-card">
                <tr>
                  <Head>{w('time')}</Head>
                  <Head>{w('would')}</Head>
                  {what === 'guard' && !answer.cost && <Head>{w('found')}</Head>}
                </tr>
              </thead>
              <tbody>
                {answer.calls.map((one, index) => (
                  <tr key={index} className="align-top">
                    <Cell>
                      <RouterLink
                        className="inline-block py-1 text-link underline decoration-line-control underline-offset-3"
                        to={`/traces/${encodeURIComponent(one.trace)}`}
                        target="_blank"
                        rel="noopener"
                      >
                        {clock(one.at)}
                      </RouterLink>
                    </Cell>
                    <Cell>
                      <bdi className="block py-1">{word(effects, 'did', one.effect)}</bdi>
                      {one.reason && (
                        <bdi className="block pb-1 text-text-muted">
                          {word(reasons, 'reason', one.reason)}
                        </bdi>
                      )}
                    </Cell>
                    {what === 'guard' && !answer.cost && (
                      <Cell>
                        <bdi className="block py-1">
                          {detectors.some((known) => known === one.detector)
                            ? t(`page.guards.detector_${one.detector}`)
                            : one.detector}
                        </bdi>
                      </Cell>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="text-small text-text-muted wrap-anywhere">
        {w('range_of', {
          from: clock(answer.from),
          to: clock(answer.to),
          has,
          looked: number(answer.looked),
        })}{' '}
        {answer.not_applied > 0 &&
          `${w('notApplied', { count: answer.not_applied, n: number(answer.not_applied) })} `}
        {w('triedAt', { time: stamp(t, at) })}
      </p>
    </>
  );
}

/** So many names are read at once; the others at a press, since each is a request. */
const AT_FIRST = 10;

/** Whose the calls are that the draft would treat in another way. */
function Touched({ touched }: { touched: PastCalls['touched'] }) {
  const { t } = useTranslation();
  const { users, ids, without_user: without } = touched;
  const w = (key: string, values?: Record<string, unknown>) => t(`page.past.${key}`, values ?? {});
  const [all, setAll] = useState(false);
  const shownIds = all ? ids : ids.slice(0, AT_FIRST);
  const { said } = useNameOf(shownIds);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // The button is gone, and the first of the new names follows it.
    if (all) list.current?.querySelectorAll('a')[AT_FIRST]?.focus();
  }, [all]);
  if (users === 0 && without === 0) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p>
        {users > 0 && `${w('touched', { count: users, n: number(users) })} `}
        {ids.length < users && `${w('touchedListed', { shown: number(ids.length) })} `}
        {without > 0 && w('withoutUser', { count: without, n: number(without) })}
      </p>
      {ids.length > 0 && (
        <ul
          ref={list}
          aria-label={w('touchedUsers')}
          className="flex min-w-0 flex-wrap gap-x-3 gap-y-1"
        >
          {shownIds.map((id, index) => (
            <li key={index} className="min-w-0 wrap-anywhere">
              <RouterLink
                className="inline-block py-1 text-link underline decoration-line-control underline-offset-3"
                to={`/users/${encodeURIComponent(id)}`}
                target="_blank"
                rel="noopener"
              >
                <bdi>{said(id)}</bdi>
              </RouterLink>
            </li>
          ))}
        </ul>
      )}
      {shownIds.length < ids.length && (
        <span>
          <Button onClick={() => setAll(true)}>{w('touchedAll', { n: number(ids.length) })}</Button>
        </span>
      )}
    </div>
  );
}

function Limits({ title, lines }: { title: string; lines: string[] }) {
  const heading = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h4 id={heading} className="font-semibold">
        {title}
      </h4>
      <ul aria-labelledby={heading} className="flex list-disc flex-col gap-1 ps-4">
        {lines.map((line) => (
          <li key={line} className="wrap-anywhere">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

const Head = ({ children }: { children: ReactNode }) => (
  <th scope="col" className="px-2 py-1 text-start align-bottom font-semibold wrap-anywhere">
    {children}
  </th>
);
const Cell = ({ children }: { children: ReactNode }) => (
  <td className="border-t border-border px-2 wrap-anywhere">{children}</td>
);
