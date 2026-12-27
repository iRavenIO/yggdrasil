// The path of a call through the gateway: rule, guard on the question, ceiling, model, guard on the
// answer. Only what Saga stores of the call is read.
import type { Span, Trace } from '../../api/hooks/saga';

export type State = 'passed' | 'changed' | 'retried' | 'stopped' | 'idle';
/** As the path is drawn: a station the call never came to is told from one with nothing to do. */
export const drawnState = (at: { state: State; reached: boolean }) =>
  at.state === 'idle' && !at.reached ? 'unreached' : at.state;
export type Station = 'rule' | 'question' | 'ceiling' | 'model' | 'answer';
export type Stage = 'input' | 'output';

export interface Found {
  guard: string;
  action: string;
  verdict: string;
  detector: string;
  /** The side the guard looked at; empty on a call from before it was kept. */
  stage: string;
}

/** One entry of a list that the generated types leave open: a try, or a find of a guard. */
export const entry = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).find(([name]) => name === key)?.[1]
    : undefined;

const textOf = (value: unknown, key: string) => {
  const found = entry(value, key);
  return typeof found === 'string' ? found : '';
};

export const foundBy = (span: Span): Found[] =>
  (span.guards ?? []).map((one) => ({
    guard: textOf(one, 'guard'),
    action: textOf(one, 'action'),
    verdict: textOf(one, 'verdict'),
    detector: textOf(one, 'detector'),
    stage: textOf(one, 'stage'),
  }));

/** The side of a find: as the call says, else as the guard is set up now. */
export const sideOf = (
  one: Found,
  stageOf: (guard: string) => Stage | undefined,
): Stage | undefined =>
  one.stage === 'input' || one.stage === 'output' ? one.stage : stageOf(one.guard);

const modelCodes = [
  'upstream_error',
  'upstream_refused',
  'upstream_timeout',
  'model_unavailable',
  'rate_limited',
];
const guardCodes = ['guard_refused', 'guard_failed'];

export interface Path {
  /** `reached` is false for a station the call never came to; an idle one may have had nothing to do. */
  stations: { station: Station; state: State; reached: boolean }[];
  /** Guard finds whose side, question or answer, is not known. */
  unplaced: number;
}

/** What the path is made from: of one step of a trace, or of the call a row of a list names. */
interface Facts {
  /** Empty when the call ended well. */
  code: string;
  rule: string;
  cached: boolean;
  tries: number;
  found: Found[];
}

/** Nothing for a step that did not pass the gateway. */
export function pathOfCall(
  span: Span,
  stageOf: (guard: string) => Stage | undefined,
): Path | undefined {
  if (span.kind !== 'call' || span.source !== 'huginn') return undefined;
  return stations(
    {
      code: span.status === 'error' ? span.code : '',
      rule: span.rule,
      cached: span.cached,
      tries: span.tries?.length ?? 0,
      found: foundBy(span),
    },
    stageOf,
  );
}

/** The same for a row of a list of traces, which carries the facts of one call. */
export function pathOfList(call: NonNullable<Trace['call']>): Path | undefined {
  if (call.source !== 'huginn') return undefined;
  const found = call.guards.map((one) => ({ ...one, guard: '', detector: '' }));
  return stations({ ...call, found }, () => undefined);
}

function stations(facts: Facts, stageOf: (guard: string) => Stage | undefined): Path {
  const { code, rule: applied, cached, tries, found } = facts;
  const refusing = (one: Found) =>
    one.verdict ? one.verdict !== 'allow' : one.action === 'refuse';
  const side = (stage: Stage): State => {
    const here = found.filter((one) => sideOf(one, stageOf) === stage);
    if (here.length === 0) return 'idle';
    if (guardCodes.includes(code) && here.some(refusing)) return 'stopped';
    return here.some((one) => one.action === 'mask') ? 'changed' : 'passed';
  };
  const rule: State = code === 'rule_refused' ? 'stopped' : applied ? 'changed' : 'idle';
  const question = rule === 'stopped' ? 'idle' : side('input');
  const before = rule === 'stopped' || question === 'stopped';
  const ceiling: State =
    before || cached ? 'idle' : code === 'ceiling_reached' ? 'stopped' : 'passed';
  const model: State =
    before || cached || (ceiling === 'stopped' && tries === 0)
      ? 'idle'
      : modelCodes.includes(code)
        ? 'stopped'
        : tries > 1
          ? 'retried'
          : 'passed';
  const answer: State =
    before || ceiling === 'stopped' || model === 'stopped' ? 'idle' : side('output');
  const stopped = before || ceiling === 'stopped';
  return {
    stations: [
      { station: 'rule', state: rule, reached: true },
      { station: 'question', state: question, reached: rule !== 'stopped' },
      { station: 'ceiling', state: ceiling, reached: !before && !cached },
      { station: 'model', state: model, reached: model !== 'idle' },
      { station: 'answer', state: answer, reached: !stopped && model !== 'stopped' },
    ],
    unplaced: found.filter((one) => sideOf(one, stageOf) === undefined).length,
  };
}
