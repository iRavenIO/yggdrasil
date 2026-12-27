// Why a span has, or has not, its content.
import type { Span } from '../../api/hooks/saga';

export type ContentState = 'facts' | 'leftOut' | 'ended' | 'shown';

type Stated = Pick<
  Span,
  'level' | 'content_left_out' | 'content_until' | 'input' | 'output' | 'media'
>;

export function contentState(span: Stated, now: number): ContentState {
  if (span.level === 'facts') return 'facts';
  if (span.content_left_out) return 'leftOut';
  const empty = !span.input && !span.output && !span.media?.length;
  if (empty && Date.parse(span.content_until) <= now) return 'ended';
  return 'shown';
}

/** An embedding, a look-up and a tool take text and hold no talk. */
type Talked = Pick<
  Span,
  'span' | 'parent' | 'kind' | 'at' | 'door' | 'model' | 'model_name' | 'input' | 'output' | 'meta'
>;

const asksModel = (span: Talked) =>
  span.door !== 'embeddings' &&
  // A program's embedding has no door and no kind of its own: its operation says it.
  span.meta?.['operation_name'] !== 'embeddings' &&
  (span.kind === 'call' ||
    (!!(span.model_name || span.model) && span.kind !== 'retrieval' && span.kind !== 'tool'));
const holds = (span: Talked) => !!(span.input || span.output);
/** A span that has something to say about a talk: it asked a model, or it holds text. */
export const talks = (span: Talked) => asksModel(span) || holds(span);
/** The last by time; at the same time the gateway's own call. */
const lastOf = <T extends Talked>(spans: T[]) =>
  spans.reduce<T | undefined>((last, one) => {
    const after = last ? Date.parse(one.at) - Date.parse(last.at) : 1;
    return after > 0 || (after === 0 && (one.kind === 'call' || last?.kind !== 'call'))
      ? one
      : last;
  }, undefined);

/**
 * The span that holds the talk of a trace: the last one that asked a model. Where its content was
 * withheld or left out it is still the one, so that the page can say why; only its parent or child,
 * the same call, may hold the content for it. An earlier call never takes its place.
 */
export function talkSpan<T extends Talked>(spans: T[]): T | undefined {
  const asked = spans.filter(asksModel);
  const last = lastOf(asked);
  if (!last) return lastOf(spans.filter(holds)) ?? spans[0];
  if (holds(last)) return last;
  const same = asked.filter(
    (one) => (one.span === last.parent || one.parent === last.span) && holds(one),
  );
  return lastOf(same) ?? last;
}

/**
 * The span that a page of one trace opens on: the first one, and where that holds nothing, the one
 * that holds the talk, or the one of which the page can say why its content is not there.
 */
export function openingSpan<T extends Talked & Stated>(
  spans: T[],
  first: string | undefined,
): string {
  const start = spans.find((one) => one.span === first);
  const talk = start && holds(start) ? undefined : talkSpan(spans);
  const says = talk && (holds(talk) || contentState(talk, Date.now()) !== 'shown');
  return (says ? talk.span : first) ?? '';
}
