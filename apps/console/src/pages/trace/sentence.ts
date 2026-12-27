// What the sentence on top of a trace says. The rules are tried in this order,
// and the first that holds is said. Nothing is guessed.
import type { Span } from '../../api/hooks/saga';
import { entry } from './path';

export type Sentence =
  | { rule: 'refused' | 'failed' | 'stepFailed'; name: string; code: string }
  | { rule: 'retried'; name: string; tries: number; ms: number }
  | { rule: 'long'; name: string; ms: number; of: number };

export const refusals = [
  'ceiling_reached',
  'rule_refused',
  'guard_refused',
  'guard_failed',
  'rate_limited',
];
const LONG = 10_000;

export const msOf = (one: unknown) => {
  const found = entry(one, 'ms');
  return typeof found === 'number' ? found : 0;
};

export function sentenceOf(spans: Span[], took: number): Sentence | undefined {
  const failed = spans.filter((span) => span.status === 'error');
  const said = (rule: 'refused' | 'failed' | 'stepFailed', span: Span): Sentence => ({
    rule,
    name: span.name,
    code: span.code,
  });
  const refused = failed.find((span) => refusals.includes(span.code));
  if (refused) return said('refused', refused);
  const ids = new Set(spans.map((span) => span.span));
  const first = failed.find((span) => !ids.has(span.parent));
  if (first) return said('failed', first);
  if (failed[0]) return said('stepFailed', failed[0]);
  const again = spans.find((span) => (span.tries?.length ?? 0) > 1);
  if (again) {
    const tries = again.tries!;
    const lost = tries.slice(0, -1).reduce<number>((sum, one) => sum + msOf(one), 0);
    return { rule: 'retried', name: again.name, tries: tries.length, ms: lost };
  }
  if (took < LONG) return undefined;
  const parents = new Set(spans.map((span) => span.parent));
  const longest = spans.filter((span) => !parents.has(span.span)).sort((a, b) => b.ms - a.ms)[0];
  if (!longest || longest.ms * 2 < took) return undefined;
  return { rule: 'long', name: longest.name, ms: longest.ms, of: took };
}
