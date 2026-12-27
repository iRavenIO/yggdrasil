// @vitest-environment jsdom
// One session as one conversation, against a fake Saga. All content is made up.
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Span, Trace } from '../../api/hooks/saga';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, show } from '../../test/render';
import { place } from './continuation';
import { AT_ONCE, MOST_CHARS, MOST_PARTS } from './SessionConversation';

const { server, log } = heimdall();
let asked: Request[] = [];
server.events.on('request:start', ({ request }) => {
  if (new URL(request.url).pathname.startsWith('/saga/v1/traces')) asked.push(request);
});
const ids = () => asked.map((one) => new URL(one.url).pathname.split('/').at(-1));
/** Which parts are near the view: all, unless a test says which. */
let near: (trace: string) => boolean = () => true;
let watching: (() => void)[] = [];

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  server.use(...around());
  asked = [];
  near = () => true;
  watching = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly tell: (entries: object[]) => void) {}
      observe(element: HTMLElement) {
        const see = () => {
          this.tell([{ isIntersecting: near(element.dataset['trace'] ?? '') }]);
        };
        watching.push(see);
        see();
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});
afterAll(() => server.close());

const time = (n: number) => new Date(Date.parse('2026-12-01T10:00:00Z') + n * 60_000).toISOString();
const trace = (n: number): Trace => ({
  trace: `tr${n}`,
  first_at: time(n),
  last_at: time(n),
  root_name: `turn ${n}`,
  root_kind: 'call',
  user: 'usr_1',
  session: 'ses_1',
  spans: 1,
  calls: 1,
  errors: 0,
  ms: 1,
  input_token: 1,
  output_token: 1,
  credits: 1,
  names: [],
  models: [],
  tags: {},
  scores: [],
  call: null,
});

const span = (id: string, over: Partial<Span> = {}): Span => ({
  tenant: 't',
  held_credits: 0,
  withheld: false,
  stands_for: 0,
  trace: 'tr1',
  span: id,
  parent: '',
  session: 'ses_1',
  kind: 'call',
  name: id,
  source: 'gateway',
  at: time(0),
  ms: 1,
  first_ms: 1,
  status: 'ok',
  code: '',
  user: 'usr_1',
  groups: [],
  key: '',
  client: '',
  caller: '',
  model_name: 'm',
  model: 'm',
  provider: 'p',
  route: '',
  door: 'openai_chat',
  rule: '',
  policy: '',
  cached: false,
  stream: false,
  tries: [],
  guards: [],
  prompt_name: '',
  prompt_version: 0,
  usage: {
    input_token: 0,
    cached_input_token: 0,
    cache_write_token: 0,
    output_token: 0,
    reasoning_token: 0,
    image: 0,
    audio_second: 0,
    video_second: 0,
    character: 0,
    request: 0,
  },
  credits: 0,
  guard_credits: 0,
  tags: {},
  meta: {},
  level: 'content',
  written_at: time(0),
  content_until: '2999-01-01T00:00:00Z',
  row_until: '2999-01-01T00:00:00Z',
  input: '',
  output: '',
  media: [],
  cut: [],
  ...over,
});

const user = (content: string) => ({ role: 'user', content });
const model = (content: string) => ({ role: 'assistant', content });
const chat = (messages: object[], answer: string) => ({
  input: JSON.stringify({ messages }),
  output: JSON.stringify({ choices: [{ message: model(answer) }] }),
});

// A history that grows, sent again with each call; one call of the messages door; a shortened one.
const grown = [
  chat([user('first question')], 'first answer'),
  chat([user('first question'), model('first answer'), user('second question')], 'second answer'),
  {
    door: 'anthropic_messages',
    input: JSON.stringify({
      messages: [
        user('first question'),
        model('first answer'),
        user('second question'),
        model('second answer'),
        user('third question'),
      ],
    }),
    output: JSON.stringify({
      role: 'assistant',
      content: [{ type: 'text', text: 'third answer' }],
    }),
  },
  chat([user('second question'), model('second answer'), user('fourth question')], 'last answer'),
];

const answer = (spans: Span[], over: object = {}) =>
  HttpResponse.json({
    trace: trace(1),
    spans,
    scores: [],
    content: true,
    ...over,
  });

function session(spans: Span[][], over: { truncated?: boolean } = {}, order?: number[]) {
  const traces = (order ?? spans.map((_, i) => i)).map((i) => trace(i + 1));
  return [
    http.get(at('/saga/v1/sessions/ses_1'), () =>
      HttpResponse.json({ session: {}, traces, ...over }),
    ),
    http.get(at('/saga/v1/traces/:id'), ({ params }) =>
      answer(spans[Number(String(params['id']).slice(2)) - 1]!),
    ),
  ];
}
const calls = (over: Partial<Span>[]) => over.map((one, i) => [span(`s${i}`, one)]);

async function open(role = 'admin', query = '?view=conversation') {
  return show(log, `/sessions/ses_1${query}`, role);
}
const part = (n: number) => document.querySelector<HTMLElement>(`li[data-trace="tr${n}"]`)!;
const texts = (n: number) =>
  [...part(n).querySelectorAll('li[data-role] [dir="auto"]')].map((one) => one.textContent);
const says = (n: number, words: string | RegExp) =>
  waitFor(() => expect(within(part(n)).getByText(words)).toBeTruthy());

describe('the conversation of a session', () => {
  test('shows each turn once, and says when a new conversation begins', async () => {
    server.use(...session(calls(grown)));
    await open();
    await says(4, 'last answer');
    expect(texts(1)).toEqual(['first question', 'first answer']);
    expect(texts(2)).toEqual(['second question', 'second answer']);
    // Another door, the same history.
    expect(texts(3)).toEqual(['third question', 'third answer']);
    expect(within(part(2)).getByText(/not repeated: 2/)).toBeTruthy();
    // Shortened: all of it, and a line.
    expect(texts(4)).toEqual([
      'second question',
      'second answer',
      'fourth question',
      'last answer',
    ]);
    expect(screen.getAllByText('A new conversation begins here.')).toHaveLength(1);
    expect(within(part(4)).getByText('A new conversation begins here.')).toBeTruthy();
    expect(within(part(1)).getByRole('link', { name: 'Open the trace' }).getAttribute('href')).toBe(
      '/console/traces/tr1',
    );
    await accessible();
  });

  test('takes the last call of each trace', async () => {
    server.use(
      ...session([
        [
          span('a', { at: time(2), ...chat([user('late')], 'later answer') }),
          span('b', { at: time(1), ...chat([user('early')], 'early answer') }),
          span('c', { at: time(3), kind: 'tool', input: 'tool input' }),
        ],
        [span('d', { kind: 'tool' })],
      ]),
    );
    await open();
    await says(2, 'This trace has no model call.');
    expect(texts(1)).toEqual(['late', 'later answer']);
    expect(document.body.textContent).not.toContain('tool input');
  });

  test('shows hostile text as text', async () => {
    const bad = '<img src=x onerror=alert(1)>';
    server.use(...session(calls([chat([user(bad)], 'ok')])));
    await open();
    await says(1, bad);
    expect(document.querySelector('img')).toBeNull();
  });

  test('keeps the order of time whatever order the answers come in, three at once', async () => {
    const release = new Map<string, () => void>();
    const spans = calls([0, 1, 2, 3, 4].map((n) => chat([user(`q${n}`)], `a${n}`)));
    server.use(...session(spans, {}, [4, 0, 1, 2, 3]));
    server.use(
      http.get(at('/saga/v1/traces/:id'), async ({ params }) => {
        const id = String(params['id']);
        await new Promise<void>((done) => release.set(id, done));
        return answer(spans[Number(id.slice(2)) - 1]!);
      }),
    );
    await open();
    await waitFor(() => expect(release.size).toBe(AT_ONCE));
    expect(ids()).toEqual(['tr1', 'tr2', 'tr3']);
    act(() => release.get('tr3')!());
    await waitFor(() => expect(release.size).toBe(4));
    // The third has answered; it waits for those before it.
    expect(within(part(3)).getByText('Loading.')).toBeTruthy();
    act(() => release.get('tr2')!());
    await waitFor(() => expect(release.size).toBe(5));
    // The second has answered and the first has not.
    expect(within(part(2)).getByText('Loading.')).toBeTruthy();
    act(() => ['tr1', 'tr4', 'tr5'].forEach((id) => release.get(id)!()));
    await says(5, 'a4');
    expect(
      [...document.querySelectorAll('li[data-trace]')].map((one) => one.getAttribute('data-trace')),
    ).toEqual(['tr1', 'tr2', 'tr3', 'tr4', 'tr5']);
  });

  test('asks for a trace only when its part comes near, and for those before it', async () => {
    near = () => false;
    server.use(...session(calls(grown)));
    await open();
    await waitFor(() => expect(document.querySelectorAll('li[data-trace]')).toHaveLength(4));
    expect(asked).toEqual([]);
    near = (id) => id === 'tr2';
    act(() => watching.forEach((see) => see()));
    await says(2, 'second answer');
    expect(ids()).toEqual(['tr1', 'tr2']);
  });

  test('ends its requests when the page is left', async () => {
    server.use(...session(calls(grown)));
    server.use(http.get(at('/saga/v1/traces/:id'), () => new Promise<never>(() => {})));
    const view = await open();
    await waitFor(() => expect(asked).toHaveLength(AT_ONCE));
    view.unmount();
    await waitFor(() => expect(asked.map((one) => one.signal.aborted)).toEqual([true, true, true]));
  });

  test('shows at most so many traces, and says so', async () => {
    const spans = calls(Array.from({ length: MOST_PARTS + 2 }, () => ({})));
    server.use(...session(spans));
    await open();
    await waitFor(() => expect(asked).toHaveLength(MOST_PARTS), { timeout: 60_000 });
    expect(document.querySelectorAll('li[data-trace]')).toHaveLength(MOST_PARTS);
    // No trace is asked for twice.
    expect(new Set(ids()).size).toBe(asked.length);
    expect(screen.getByText(/Only the first 100 traces/)).toBeTruthy();
  }, 120_000);

  test('keeps no more content than its bound, and says so', async () => {
    const half = 'x'.repeat(MOST_CHARS / 2 + 1);
    const spans = calls([1, 2, 3, 4, 5, 6].map(() => ({ input: half, door: 'none' })));
    server.use(...session(spans));
    await open();
    await says(6, /keeps no more content/);
    expect(screen.getAllByText(/keeps no more content/)).toHaveLength(5);
    // Time for what was on the way to be answered. A slow machine asks no more for it.
    await act(() => new Promise((done) => setTimeout(done, 500)));
    // Three were on the way when the bound was reached.
    expect(asked.length).toBeLessThanOrEqual(AT_ONCE + 1);
  }, 120_000);

  test('a trace that fails says so, can be tried again, and hides no turn after it', async () => {
    let fail = true;
    server.use(
      http.get(at('/saga/v1/traces/tr2'), () =>
        fail ? failure(500, 'internal') : answer([span('s1', grown[1]!)]),
      ),
      ...session(calls(grown)),
    );
    const { user: person } = await open();
    await says(3, 'third answer');
    expect(within(part(2)).getByText('rqs_9')).toBeTruthy();
    expect(texts(3)).toEqual([
      'second question',
      'second answer',
      'third question',
      'third answer',
    ]);
    fail = false;
    await person.click(within(part(2)).getByRole('button', { name: 'Try again' }));
    await says(2, 'second answer');
    expect(texts(3)).toEqual(['third question', 'third answer']);
  });

  test('tells for each part why there is no content, or not all of it', async () => {
    server.use(
      ...session(
        [
          [span('a', { level: 'facts' })],
          [span('b', { content_until: '2020-01-01T00:00:00Z' })],
          [span('c', { content_left_out: true })],
          [span('d', { cut: ['input'], input: '{"messages":[{"role":"user","con' })],
          [span('e', chat([user('whole')], 'fine'))],
        ],
        { truncated: true },
      ),
    );
    server.use(
      http.get(at('/saga/v1/traces/tr5'), () =>
        answer([span('e', chat([user('whole')], 'fine'))], { truncated: true }),
      ),
    );
    await open();
    await says(5, 'fine');
    await says(1, /level "facts"/);
    await says(2, /no longer kept/);
    await says(3, /left out of the answer/);
    expect(within(part(3)).getByRole('button', { name: 'Load the content' })).toBeTruthy();
    await says(4, /The input was cut/);
    await says(5, /later call may be missing/);
    expect(screen.getByText(/more traces than are shown/)).toBeTruthy();
    // What was cut is compared with nothing.
    expect(screen.queryByText('A new conversation begins here.')).toBeNull();
  });

  test('an answer without content is shown without it', async () => {
    server.use(
      http.get(at('/saga/v1/traces/:id'), () => answer([span('a', grown[0]!)], { content: false })),
      ...session(calls(grown)),
    );
    await open();
    await says(1, /the service did not allow it/);
    expect(document.body.textContent).not.toContain('first question');
  });

  test('without the permission for content no trace is asked for', async () => {
    server.use(...session(calls(grown)));
    await open('reader');
    expect(await screen.findByText(/Only the list is shown/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'turn 1' })).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(asked).toEqual([]);
    await accessible();
  });

  test('the list stays, and the choice is in the address', async () => {
    server.use(...session(calls(grown)));
    const { user: person } = await open('admin', '');
    expect(await screen.findByRole('link', { name: 'turn 1' })).toBeTruthy();
    expect(asked).toEqual([]);
    await person.click(screen.getByRole('tab', { name: 'One conversation' }));
    await says(1, 'first answer');
    expect(window.location.search).toBe('?view=conversation');
    await person.click(screen.getByRole('tab', { name: 'List of traces' }));
    expect(window.location.search).toBe('');
  });
});

test('a turn too deep to compare is shown again, never dropped', () => {
  const deep = `{"messages":[{"role":"user","content":[{"type":"z","a":${'['.repeat(60)}${']'.repeat(60)}}]}]}`;
  const said = { door: 'openai_chat', input: deep, output: '' };
  const first = place([], said);
  expect(place(first.history, said)).toMatchObject({ from: 0, starts: true });
});

test('an input that was not kept starts no new conversation', async () => {
  const lost = { input: '', output: grown[1]!.output, cut: ['unreadable:input'] };
  server.use(...session(calls([grown[0]!, lost, grown[1]!])));
  await open();
  await says(3, 'second answer');
  expect(screen.queryByText('A new conversation begins here.')).toBeNull();
});

describe("the conversation of a traced program's session", () => {
  // What a traced program sends: no span of kind "call", and a root that holds nothing.
  const program = (over: Partial<Span> = {}) => [
    span('root', { kind: 'agent', model_name: '', model: '', door: '' }),
    span('asked', { kind: 'custom', parent: 'root', door: '', ...over }),
  ];

  test("shows what a program's model span holds under an empty root", async () => {
    server.use(...session([program(chat([user('where is it')], 'on its way'))]));
    await open();
    // A program's span has no door of the gateway, so its content stands as it was sent.
    await waitFor(() => expect(part(1).textContent).toContain('on its way'));
    expect(screen.queryByText('No content was recorded.')).toBeNull();
  });

  test('still says why, when the span that asked holds nothing', async () => {
    server.use(...session([program({ withheld: true })]));
    await open();
    await says(1, /refused/i);
  });
});
