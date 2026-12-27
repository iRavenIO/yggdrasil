// What the answer of a try on past calls proves, and no more.
import { ApiError } from '../../api/client';
import type { PastCalls } from '../../api/hooks/huginn';

/** The most traces of one try. It is sent, since the page names it. */
export const MOST = 100;

// The names of the server that have words here. Any other is shown as it came.
export const effects = ['refuse', 'mask', 'flag', 'change'];
export const reasons = ['not_maskable', 'not_readable'];
export const stops = ['time', 'rate', 'ceiling', 'requests', 'failed'];
/** Why a call was not tried. */
export const untried = [
  'not_kept',
  'withheld',
  'cut',
  'no_answer',
  'not_readable',
  'user_facts',
  'too_large',
  'model_guard',
  'program_error',
  'ceiling',
  'not_maskable',
  'time',
  'requests',
  'model_failed',
];
/** Why a trace was not read. */
export const unread = ['not_kept', 'too_large', 'program_error'];

/** A number that a newer server may add to an answer counts too. */
const sum = (counts: object) =>
  Object.values(counts).reduce<number>((all, one) => all + (typeof one === 'number' ? one : 0), 0);

export interface Proof {
  /** `empty`: there was no call to try. `nothing`: there may have been some, and none was tried. */
  says: 'empty' | 'nothing' | 'none' | 'some';
  /** Every call of the range was tried, on a text that was not masked before. */
  whole: boolean;
  /** Traces of the range that were not reached. */
  more: number;
  /** Calls that the draft would have treated in another way. */
  hits: number;
}

export function proves(answer: PastCalls): Proof {
  const hits = sum(answer.would);
  const more = answer.not_reached;
  const whole =
    !answer.stopped &&
    more === 0 &&
    sum(answer.not_tried) === 0 &&
    sum(answer.traces_not_read) === 0 &&
    answer.already_masked === 0;
  const says = answer.tried === 0 ? (whole ? 'empty' : 'nothing') : hits > 0 ? 'some' : 'none';
  return { says, whole, more, hits };
}

/** The first whole second after the wait that a 429 asks for, or nothing when it names none. */
export function retryAt(error: ApiError, now = Date.now()): Date | undefined {
  const { details } = error;
  if (typeof details !== 'object' || details === null || !('retry_after' in details)) return;
  const wait: unknown = details.retry_after;
  if (typeof wait !== 'number' || !(wait >= 0 && wait <= 86_400)) return;
  return new Date(Math.ceil(now / 1000 + wait) * 1000);
}

/**
 * Whether a request may have reached the server although no answer of the server came back: nothing
 * arrived, what arrived cannot be read, or something on the way answered in its place.
 */
export function lostAnswer(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  const { status, code } = error;
  return status === 0 || status < 300 || status === 502 || status === 504 || code === 'internal';
}
