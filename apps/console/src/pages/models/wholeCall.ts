// What a try of a whole call sends, and what its answer says. Nothing here
// says more than the answer: what was not run is never "passed", and "unknown" is never a yes or a no.
import type { KeyValue } from '@iraven/odin-ui';

import type { TriedCall } from '../../api/hooks/huginn';

/** The steps in the order of the gateway. The answer holds those that ran. */
export const order = [
  'access',
  'read',
  'limits',
  'rules',
  'wishes',
  'name',
  'guards',
  'cache',
  'chain',
  'ceilings',
  'request',
];
/** What the server may name as not run. Any other is shown as it came. */
export const undecided = ['model_guard', 'cache', 'draw', 'provider', 'address'];

// The names of the server for which there are words in locales/en.json.
export const refusals = [
  'forbidden',
  'invalid_request',
  'body_too_large',
  'rate_limited',
  'rule_refused',
  'name_not_found',
  'guard_refused',
  'cache_unavailable',
  'meter_unavailable',
  'ceiling_reached',
  'price_missing',
  'model_unavailable',
  'override_not_allowed',
];
export const reasons = [
  'not_maskable',
  'not_readable',
  'not_in_time',
  'too_many_texts',
  'guard_failed',
];
export const results = ['passed', 'flagged', 'masked', 'refused', 'not_run', 'not_reached'];
export const subjects = ['installation', 'group', 'user', 'key', 'provider'];
export const windows = ['day', 'week', 'month'];
export const perMinute = ['rpm', 'tpm', 'concurrent'] as const;
export const policies = ['priority', 'split', 'cheapest', 'fastest', 'stable'];
/** The details of a refusal that the server repeats, in the order in which they are read. */
export const details = [
  'guard',
  'detector',
  'reason',
  'subject_kind',
  'limit',
  'window',
  'resets_at',
  'retry_after',
  'field',
  'feature',
];

export type State =
  | 'passed'
  /** It passed, but something of it was not run. */
  | 'partly'
  | 'notLooked'
  | 'refused'
  /** It refused, but what was not run could change that. */
  | 'maybeRefused'
  | 'notRun'
  /** A result that this console does not know. */
  | 'newer';

export interface Step {
  step: string;
  state: State;
  /** As the server wrote it. */
  result: string;
  why?: 'ended' | 'provider' | 'unsaid';
}

export interface Conclusion {
  says: 'allowed' | 'refused' | 'unknown' | 'newer';
  /** The step that refused. */
  at: string | undefined;
}

export function conclude(answer: TriedCall): Conclusion {
  const outcome: string = answer.outcome;
  const known = ['allowed', 'refused', 'unknown'] as const;
  return {
    says: known.find((one) => one === outcome) ?? 'newer',
    at: answer.steps.find((one) => one.result === 'refused')?.step,
  };
}

/** The steps that ran, as they came, and then those that did not. */
export function stepsOf(answer: TriedCall): Step[] {
  const { says, at } = conclude(answer);
  const depends = (what: string) => answer.depends_on.some((one) => one === what);
  const asks = answer.guards.input.some((one) => one.result === 'not_run');
  const state = (step: string, result: string): State => {
    if (result === 'refused') return says === 'refused' ? 'refused' : 'maybeRefused';
    if (result !== 'passed') return 'newer';
    if (step === 'cache' && answer.cache !== 'off') return 'notLooked';
    if (step === 'guards' && (asks || depends('model_guard'))) return 'partly';
    if (step === 'request' && depends('address')) return 'partly';
    return 'passed';
  };
  const ran = answer.steps.map(({ step, result }): Step => ({
    step,
    state: state(step, result),
    result,
  }));
  const left = order
    .filter((step) => !ran.some((one) => one.step === step))
    .map((step): Step => ({
      step,
      state: 'notRun',
      why: at ? 'ended' : step === 'request' && depends('provider') ? 'provider' : 'unsaid',
      result: '',
    }));
  return [...ran, ...left];
}

export const doors = [
  'openai_chat',
  'openai_responses',
  'anthropic_messages',
  'embeddings',
  'native',
] as const;
export type Door = (typeof doors)[number];
export const kinds = ['user', 'app', 'user_key', 'key'] as const;
export type Kind = (typeof kinds)[number];

export interface Described {
  door: Door;
  /** For the native door only. */
  driver: string;
  path: string;
  /** JSON, as it was typed. */
  body: string;
  tags: KeyValue[];
  kind: Kind;
  user: string;
  /** A key goes with the rights that it holds. The server does not read them, nor when it ends. */
  key: { id: string; scopes?: string[]; expires?: string } | undefined;
}

/** What the page knows of a caller and the answer does not say. */
export interface Known {
  /** Whose rights the server takes for granted, since they are not sent. */
  taken?: 'app' | 'user_key' | 'key';
  /** The gateway refuses the key, and a try does not see it. */
  expired: boolean;
}
export const isExpired = (at: string | null | undefined, now: number) =>
  !!at && Date.parse(at) <= now;
export function knownOf({ kind, key }: Pick<Described, 'kind' | 'key'>, now: number): Known {
  if (kind === 'user') return { expired: false };
  if (kind === 'app') return { taken: 'app', expired: false };
  return { ...(!key?.scopes && { taken: kind }), expired: isExpired(key?.expires, now) };
}

/** 1 MiB for the whole request. */
export const LARGEST = 1 << 20;
export const size = (text: string) => new TextEncoder().encode(text).length;

/**
 * The request. The body goes into it as it was typed: writing it anew would change its long numbers and
 * drop a name that stands there twice, and then the try would be of another call. It must be JSON.
 */
export function textOf(call: Described): string {
  const { door, driver, path, body, tags, kind, user, key } = call;
  const withKey = key && (kind === 'key' || kind === 'user_key');
  const head = JSON.stringify({
    door,
    ...(door === 'native' && { driver, path: path.trim() }),
    ...(tags.length > 0 && { tags: Object.fromEntries(tags.map((one) => [one.key, one.value])) }),
    caller: {
      kind,
      ...(user && { user }),
      ...(withKey && { key: key.id }),
      ...(withKey && key.scopes && { scopes: key.scopes }),
    },
  });
  return `${head.slice(0, -1)},"body":${body}}`;
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function objectOf(text: string): Record<string, unknown> | undefined {
  if (!isJson(text)) return undefined;
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

/** The name that a body asks for, or nothing. */
export function modelOf(text: string): string {
  const model = objectOf(text)?.['model'];
  return typeof model === 'string' ? model : '';
}

/** Where a string of valid JSON ends that begins here. */
function endOfString(text: string, from: number): number {
  let at = from + 1;
  while (text[at] !== '"') at += text[at] === '\\' ? 2 : 1;
  return at + 1;
}

/**
 * Where the value of `model` stands in a JSON object. Of two it is the last, as JSON.parse reads it; the
 * gateway refuses such a body.
 */
function spanOfModel(text: string): [number, number] | undefined {
  if (!objectOf(text)) return undefined;
  let found: [number, number] | undefined;
  let depth = 0;
  let name = '';
  /** Between the colon and the end of a member of the outer object. */
  let inValue = false;
  let start = -1;
  let last = 0;
  for (let at = 0; at < text.length;) {
    const sign = text.charAt(at);
    if (sign <= ' ') {
      at += 1;
      continue;
    }
    const end = sign === '"' ? endOfString(text, at) : at + 1;
    if (inValue && depth === 1 && (sign === ',' || sign === '}')) {
      if (JSON.parse(name) === 'model') found = [start, last];
      inValue = false;
    } else if (inValue) {
      if (start < 0) start = at;
    } else if (sign === '"') {
      name = text.slice(at, end);
    } else if (sign === ':') {
      inValue = true;
      start = -1;
    }
    if (sign === '{' || sign === '[') depth += 1;
    if (sign === '}' || sign === ']') depth -= 1;
    last = end;
    at = end;
  }
  return found;
}

/** The body with this name as its model, and every other byte as it was typed; nothing without a model. */
export function withModel(text: string, model: string): string | undefined {
  const span = spanOfModel(text);
  return span && text.slice(0, span[0]) + JSON.stringify(model) + text.slice(span[1]);
}

/** A small body of each door, to begin with. */
export function fresh(door: Door, model = ''): string {
  const messages = [{ role: 'user', content: 'Hello' }];
  const bodies: Record<Door, object> = {
    openai_chat: { model, messages },
    openai_responses: { model, input: 'Hello' },
    anthropic_messages: { model, max_tokens: 256, messages },
    embeddings: { model, input: 'Hello' },
    native: { model },
  };
  return JSON.stringify(bodies[door], null, 2);
}
