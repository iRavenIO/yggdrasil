// Which span of a trace holds the talk.
import { describe, expect, test } from 'vitest';

import type { Span } from '../../api/hooks/saga';
import { openingSpan, talkSpan } from './content';

const span = (id: string, kind: string, at: number, over: Partial<Span> = {}) => ({
  span: id,
  parent: '',
  meta: {},
  kind,
  at: `2026-12-01T10:00:0${at}Z`,
  model_name: '',
  model: '',
  door: '',
  input: '',
  output: '',
  ...over,
});
const asked = { model_name: 'm', input: 'a question' };
const root = span('root', 'agent', 0);
const chosen = (spans: ReturnType<typeof span>[]) => talkSpan(spans)?.span;

describe('the span that holds the talk', () => {
  test('a last call whose content is not there is shown, never an earlier one', () => {
    const first = span('first', 'call', 1, asked);
    for (const over of [{ level: 'facts' }, { content_left_out: true }, {}]) {
      const last = span('last', 'call', 2, { model_name: 'm', ...over });
      expect(chosen([root, first, last])).toBe('last');
      // With no reason to tell, the page of a trace stays on its first span.
      const why = 'level' in over || 'content_left_out' in over;
      const states = [root, first, last].map((one) => ({
        level: 'all' as const,
        content_until: '2999-01-01T00:00:00Z',
        ...one,
      }));
      expect(openingSpan(states, 'root')).toBe(why ? 'last' : 'root');
    }
  });
  test('the parent or child of the same call holds the content for it', () => {
    const wrapper = span('wrapper', 'custom', 1, asked);
    expect(chosen([wrapper, span('call', 'call', 2, { model_name: 'm', parent: 'wrapper' })])).toBe(
      'wrapper',
    );
  });
  test("a program's embedding, in the shape saga writes it", () => {
    const embedding = span('embedding', 'custom', 2, {
      ...asked,
      // As saga stores it: without its prefix (internal/ingest/otlp/mapping_test.go).
      meta: { operation_name: 'embeddings' },
    });
    expect(chosen([root, span('answer', 'custom', 1, asked), embedding])).toBe('answer');
  });
  test('a model span of a program, below an empty root', () => {
    expect(chosen([root, span('model', 'custom', 1, asked)])).toBe('model');
  });
  test('not an embedding or a tool that came after the answer', () => {
    const spans = [
      root,
      span('answer', 'custom', 1, asked),
      span('embedding', 'retrieval', 2, asked),
      span('tool', 'tool', 3, asked),
      span('vectors', 'call', 4, { ...asked, door: 'embeddings' }),
    ];
    expect(chosen(spans)).toBe('answer');
  });
  test("the last by time, and a gateway's call over a program's span of the same time", () => {
    const older = span('older', 'custom', 1, asked);
    expect(chosen([span('call', 'call', 2, asked), older])).toBe('call');
    expect(chosen([span('call', 'call', 1, asked), older])).toBe('call');
    expect(chosen([older, span('call', 'call', 1, asked)])).toBe('call');
  });
  test('the last that asked and holds nothing, so that the page can say why', () => {
    const spans = [root, span('refused', 'call', 1), span('log', 'step', 2, { input: 'x' })];
    expect(chosen(spans)).toBe('refused');
  });
  test('else the last that holds content, else the first', () => {
    expect(chosen([root, span('a', 'step', 1, { output: 'x' }), span('b', 'step', 2)])).toBe('a');
    expect(chosen([root, span('b', 'step', 2)])).toBe('root');
    expect(chosen([])).toBeUndefined();
  });
});
