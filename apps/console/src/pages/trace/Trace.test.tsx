// @vitest-environment jsdom
// The page of a trace against a fake Saga that answers as its description says.
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { traceId } from '../../api/hooks/saga';
import type { Span, Tree } from '../../api/hooks/saga';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

import { handedOver } from '../playground/draft';
const { server, log } = heimdall();
let sent: string[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/saga/'))
    sent.push(`${request.method} ${url.pathname}${url.search}`);
});
const logged: unknown[] = [];
let inView = true;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  server.use(...around());
  sent = [];
  logged.length = 0;
  inView = true;
  for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, name).mockImplementation((...words) => void logged.push(...words));
  }
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly tell: (entries: object[]) => void) {}
      observe() {
        if (inView) this.tell([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});
afterAll(() => server.close());

const start = Date.parse('2026-12-01T10:00:00.000Z');
const sha = 'd'.repeat(64);
const picture = `odin-media://${sha}/image/png`;
const chatInput = JSON.stringify({
  messages: [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'secret question' },
        { type: 'image_url', image_url: { url: picture } },
      ],
    },
  ],
});

const span = (id: string, over: Partial<Span> = {}): Span => ({
  tenant: 't',
  trace: 'tr1',
  span: id,
  parent: '',
  session: '',
  kind: 'call',
  name: `span ${id}`,
  source: 'gateway',
  at: new Date(start).toISOString(),
  ms: 100,
  first_ms: 5,
  status: 'ok',
  code: '',
  user: 'usr_1',
  groups: [],
  key: '',
  client: '',
  caller: '',
  model_name: 'fast',
  model: 'demo-1',
  provider: 'prv_1',
  route: 'rte_1',
  door: 'openai_chat',
  rule: 'rul_1',
  policy: 'priority',
  held_credits: 0,
  withheld: false,
  stands_for: 0,
  cached: false,
  stream: false,
  tries: [],
  guards: [],
  prompt_name: '',
  prompt_version: 0,
  usage: {
    input_token: 3,
    cached_input_token: 0,
    cache_write_token: 0,
    output_token: 4,
    reasoning_token: 0,
    image: 0,
    audio_second: 0,
    video_second: 0,
    character: 0,
    request: 0,
  },
  credits: 1000,
  guard_credits: 0,
  tags: {},
  meta: {},
  level: 'content',
  written_at: new Date(start).toISOString(),
  content_until: '2999-01-01T00:00:00Z',
  row_until: '2999-01-01T00:00:00Z',
  input: chatInput,
  output: JSON.stringify({
    choices: [{ message: { role: 'assistant', content: 'secret answer' } }],
  }),
  media: [picture],
  cut: [],
  ...over,
});

const tree = (spans: Span[], over: Partial<Tree> = {}): Tree => ({
  trace: {
    trace: 'tr1',
    first_at: new Date(start).toISOString(),
    last_at: new Date(start).toISOString(),
    root_name: 'answer a question',
    root_kind: 'agent',
    call: null,
    user: 'usr_1',
    session: 'ses.1',
    spans: spans.length,
    calls: 1,
    errors: 0,
    ms: 400,
    input_token: 3,
    output_token: 4,
    credits: 1000,
    names: ['fast'],
    models: ['demo-1'],
    tags: {},
    scores: [],
  },
  spans,
  scores: [],
  content: true,
  ...over,
});

const ticketRoute = () =>
  http.post(at(`/saga/v1/media/${sha}/ticket`), () =>
    json({ url: `/saga/v1/media/${sha}?t=TICKET123`, expires_at: '2999-01-01T00:00:00Z' }),
  );

async function open(answer: Tree, role = 'admin', id = 'tr1') {
  server.use(
    http.get(at('/saga/v1/traces/:id'), () => HttpResponse.json(answer)),
    ticketRoute(),
  );
  const view = await show(log, `/traces/${id}`, role);
  await screen.findByRole('tree');
  return view;
}
const items = () => screen.getAllByRole('treeitem');
const media = () => sent.filter((one) => one.includes('/media'));
const tab = (name: string) => screen.getByRole('tab', { name });
const focused = () => document.activeElement?.getAttribute('data-span');

// One root, 70 children, and under each of them 70 more: 5,041 spans.
function many() {
  const spans = [span('root', { input: '', output: '', media: [] })];
  for (let a = 0; a < 71; a += 1) {
    spans.push(span(`a${a}`, { parent: 'root', at: new Date(start + 1 + a).toISOString() }));
    for (let b = 0; b < 70; b += 1) {
      spans.push(
        span(`a${a}-${b}`, { parent: `a${a}`, at: new Date(start + 1 + a).toISOString() }),
      );
    }
  }
  return spans.map((one) => ({ ...one, input: '', output: '', media: [] }));
}

describe('a large trace', () => {
  test('opens with fewer than 200 row elements and moves by the keyboard', async () => {
    const { user } = await open(tree(many()));
    const drawn = () =>
      document.querySelectorAll('[role="treeitem"], ul[aria-label="Time line"] > li').length;
    expect(many().length).toBeGreaterThan(5000);
    expect(drawn()).toBeLessThan(200);
    // Branches are closed below depth 2.
    expect(items()[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(items()[1]!.getAttribute('aria-expanded')).toBe('false');
    expect(items()[1]!.getAttribute('aria-level')).toBe('2');
    expect(items()[1]!.getAttribute('aria-setsize')).toBe('71');

    items()[0]!.focus();
    await user.keyboard('{ArrowDown}');
    expect(focused()).toBe('a0');
    await user.keyboard('{ArrowRight}');
    expect(items()[1]!.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(focused()).toBe('a0-0');
    await user.keyboard('{ArrowLeft}');
    expect(focused()).toBe('a0');
    await user.keyboard('{ArrowLeft}');
    expect(items()[1]!.getAttribute('aria-expanded')).toBe('false');
    await user.keyboard('{End}');
    expect(focused()).toBe('a70');
    expect(drawn()).toBeLessThan(200);
    await user.keyboard('{Enter}');
    expect(document.activeElement?.getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{Home}');
    expect(focused()).toBe('root');
    expect(items().filter((one) => one.tabIndex === 0)).toHaveLength(1);
  });

  test('right to left turns the arrow keys round', async () => {
    const { user } = await open(tree(many()));
    document.body.dir = 'rtl';
    items()[0]!.focus();
    await user.keyboard('{ArrowDown}{ArrowLeft}');
    expect(items()[1]!.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(items()[1]!.getAttribute('aria-expanded')).toBe('false');
    document.body.removeAttribute('dir');
  });

  test('spans in a circle, under no parent or with one id twice do not hang the page', async () => {
    await open(
      tree([
        span('a', { parent: 'b' }),
        span('b', { parent: 'a' }),
        span('c', { parent: 'c' }),
        span('d', { parent: 'gone' }),
        span('d'),
      ]),
    );
    expect(
      items()
        .map((one) => one.getAttribute('data-span'))
        .sort(),
    ).toEqual(['a', 'b', 'c', 'd']);
  });
});

test("each row's bar matches the times, also of a branch that is opened", async () => {
  const later = (ms: number) => new Date(start + ms).toISOString();
  const { user } = await open(
    tree([
      span('a', { ms: 400 }),
      span('b', { parent: 'a', at: later(100), ms: 100 }),
      span('c', { parent: 'b', at: later(300), ms: 100, status: 'error' }),
    ]),
  );
  const shown = screen.getByRole('tree');
  const bars = () =>
    [...shown.querySelectorAll<HTMLElement>('[data-bar]')].map((bar) => [
      bar.style.insetInlineStart,
      bar.style.width,
    ]);
  expect(bars()).toEqual([
    ['0%', '100%'],
    ['25%', '25%'],
  ]);
  await user.click(screen.getByRole('treeitem', { name: /span b/ }));
  await user.keyboard('{ArrowRight}');
  expect(bars()).toContainEqual(['75%', '25%']);
  await user.click(screen.getByRole('treeitem', { name: /span c/ }));
  expect(screen.getByRole('treeitem', { name: /span c/ }).getAttribute('aria-selected')).toBe(
    'true',
  );
});

describe('the chosen span', () => {
  test('shows the conversation, asks a ticket for its picture, and keeps the ticket nowhere', async () => {
    await open(tree([span('a')]));
    expect(screen.getByText('secret question')).toBeTruthy();
    expect(screen.getByText('secret answer')).toBeTruthy();
    const image = await screen.findByRole('img', { name: 'Picture (image/png)' });
    expect(image.getAttribute('src')).toBe(`/saga/v1/media/${sha}?t=TICKET123`);
    expect(media()).toEqual([`POST /saga/v1/media/${sha}/ticket`]);
    const kept = JSON.stringify([window.localStorage, window.sessionStorage]);
    expect(kept + window.location.href + logged.join(' ')).not.toContain('TICKET123');
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('asks no ticket for a picture that is not in view', async () => {
    inView = false;
    await open(tree([span('a')]));
    expect(screen.getByText('secret question')).toBeTruthy();
    expect(media()).toEqual([]);
  });

  test.each([
    'https://evil.example/x.png',
    '//evil.example/x.png',
    'javascript:alert(1)',
    `/saga/v1/media/${'e'.repeat(64)}?t=1`,
  ])('takes no other address from a ticket: %s', async (url) => {
    server.use(
      http.get(at('/saga/v1/traces/:id'), () => HttpResponse.json(tree([span('a')]))),
      http.post(at(`/saga/v1/media/${sha}/ticket`), () => json({ url, expires_at: '' })),
    );
    await show(log, '/traces/tr1', 'admin');
    expect(await screen.findByText('This file cannot be had.')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  test('has the route, the numbers and the scores', async () => {
    const tries = [
      { model: 'demo-0', provider: 'prv_0', status: 529, error: 'overloaded', ms: 12 },
    ];
    const scores = [
      {
        id: 'scr_1',
        trace: 'tr1',
        span: 'a',
        config: '',
        name: 'quality',
        app: '',
        value_number: 0.7,
        value_text: '',
        source: 'program',
        author: '',
        judge: '',
        comment: 'quite good',
        at: '',
      },
    ];
    const { user } = await open(tree([span('a', { tries })], { scores }));
    await user.click(tab('Route'));
    expect(screen.getByText('overloaded')).toBeTruthy();
    expect(screen.getByText('Not from the cache')).toBeTruthy();
    await user.click(tab('Numbers'));
    expect(screen.getByText('Output tokens', { selector: '[role="tabpanel"] dt' })).toBeTruthy();
    await user.click(tab('Scores'));
    expect(screen.getByText('quite good')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /share|add/i })).toBeNull();
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('shows names, tags and texts of a caller as text', async () => {
    const bad = '<img src=x onerror=alert(1)>';
    const spans = [span('a', { name: bad, tags: { env: bad }, meta: { note: bad }, media: [] })];
    const answer = tree(spans);
    answer.trace.root_name = bad;
    answer.trace.tags = { env: 'javascript:alert(1)' };
    answer.trace.session = '..';
    spans[0]!.input = JSON.stringify({ messages: [{ role: 'user', content: bad }] });
    const { user } = await open(answer);
    await user.click(tab('Numbers'));
    expect(screen.getAllByText(bad).length).toBeGreaterThan(2);
    expect(document.querySelector('img, script, a[href^="javascript"]')).toBeNull();
    expect(screen.queryByRole('link', { name: '..' })).toBeNull();
  });
});

describe('content', () => {
  test('a reader reads none of it and calls no media route', async () => {
    // Even if the service sent it all.
    const scores = [
      { ...({} as Tree['scores'][number]), id: 's', span: 'a', comment: 'hidden note' },
    ];
    const { user } = await open(tree([span('a', { cut: ['input'] })], { scores }), 'reader');
    expect(screen.getByRole('note').textContent).toContain('the role Developer and above');
    expect(screen.queryByRole('tab', { name: 'Conversation' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Raw' })).toBeNull();
    for (const name of ['Route', 'Numbers', 'Scores']) await user.click(tab(name));
    expect(document.body.textContent).not.toMatch(/secret|hidden note|was cut/);
    expect(document.querySelector('img')).toBeNull();
    expect(media()).toEqual([]);
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('an answer without content is shown without it, whatever the role', async () => {
    await open(tree([span('a')], { content: false }));
    expect(screen.queryByRole('tab', { name: 'Conversation' })).toBeNull();
    expect(document.body.textContent).not.toContain('secret');
    expect(media()).toEqual([]);
  });

  const none = { input: '', output: '', media: [] };
  test.each([
    ['level facts', { ...none, level: 'facts' }, /level "facts"/],
    ['ended', { ...none, content_until: '2020-01-01T00:00:00Z' }, /no longer kept.*2020/],
    ['input cut', { cut: ['input'] }, /The input was cut/],
    ['output cut', { cut: ['output'] }, /The output was cut/],
    ['a file not kept', { cut: ['media:too_large'] }, /A file was not kept \(too_large\)/],
    ['nothing said', none, /No content was recorded/],
  ])('says: %s', async (_name, over, words) => {
    await open(tree([span('a', over)]));
    expect(screen.getByText(words)).toBeTruthy();
  });

  test('a span left out for its size is loaded by itself when asked', async () => {
    const out = span('a', { content_left_out: true });
    delete out.input;
    delete out.output;
    delete out.media;
    server.use(
      http.get(at('/saga/v1/traces/:id'), ({ request }) =>
        HttpResponse.json(
          tree([new URL(request.url).searchParams.get('span') === 'a' ? span('a') : out]),
        ),
      ),
      ticketRoute(),
    );
    const { user } = await show(log, '/traces/tr1', 'admin');
    await screen.findByText(/left out of the answer/);
    expect(sent).toEqual(['GET /saga/v1/traces/tr1']);
    await user.click(screen.getByRole('button', { name: 'Load the content' }));
    expect(await screen.findByText('secret question')).toBeTruthy();
    expect(sent).toContain('GET /saga/v1/traces/tr1?span=a');
  });

  test('says when only the first 2,000 spans are there', async () => {
    await open(tree([span('a')], { truncated: true }));
    expect(screen.getByText(/more than 2,000 spans/)).toBeTruthy();
  });
});

describe('the states of the page', () => {
  test('an id is one segment of a path', () => {
    for (const bad of ['.', '..', 'a/b', 'a?b', 'a#b', '', 'x'.repeat(65)]) {
      expect(traceId(bad)).toBe(false);
    }
    expect(traceId('cal_1.a:b-2')).toBe(true);
  });

  test('loading, then an error with its code', async () => {
    server.use(http.get(at('/saga/v1/traces/:id'), () => failure(404, 'trace_not_found')));
    await show(log, '/traces/tr1', 'admin');
    expect(await screen.findByText('trace_not_found')).toBeTruthy();
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('a trace with no span', async () => {
    server.use(http.get(at('/saga/v1/traces/:id'), () => HttpResponse.json(tree([]))));
    await show(log, '/traces/tr1', 'admin');
    expect(await screen.findByText('This trace has no spans.')).toBeTruthy();
  });

  test.each(['a%2F..', 'a%2Fb', 'a%3Fspan%3D1'])(
    'an id that would name another route asks nothing: %s',
    async (id) => {
      await show(log, `/traces/${id}`, 'admin');
      await screen.findByRole('heading', { name: 'There is no such page' });
      fireEvent.focus(window);
      expect(sent).toEqual([]);
    },
  );

  test.each(['owner', 'developer', 'reader'])('opens for the role %s', async (role) => {
    await open(tree([span('a')]), role);
    expect(screen.queryByRole('tab', { name: 'Conversation' }) !== null).toBe(role !== 'reader');
  });
});

describe('what was not kept, and why', () => {
  test.each([
    ['unreadable:input', /The input was not kept: it was in a form that could not be read/],
    ['unreadable:output', /The output was not kept: it was in a form that could not be read/],
    ['media:memory', /The content was not kept: too much was waiting/],
  ])('%s', async (cut, words) => {
    await open(tree([span('a', { input: '', output: '', media: [], cut: [cut] })]));
    expect(screen.getByText(words)).toBeTruthy();
    expect(document.body.textContent).not.toContain('A file was not kept');
  });
});

test('the tabs of a span follow the direction of the document', async () => {
  document.documentElement.dir = 'rtl';
  try {
    await open(tree([span('a')]));
    expect(screen.getByRole('tablist').closest('[dir]')?.getAttribute('dir')).toBe('rtl');
  } finally {
    document.documentElement.removeAttribute('dir');
  }
});

describe('the sentence and the path', () => {
  const route = () =>
    http.get(at('/huginn/v1/admin/guards'), () =>
      HttpResponse.json({ guards: [{ id: 'grd_1', stage: 'input' }], next_cursor: null }),
    );

  test('a failed step does not make the head say that the whole failed', async () => {
    server.use(route());
    await open(
      tree([
        span('a', { source: 'huginn' }),
        span('b', { source: 'huginn', parent: 'a', status: 'error', code: 'upstream_error' }),
      ]),
    );
    // Under the name; the card has the sentence and what to do.
    expect(screen.getAllByText('One step failed')).toHaveLength(1);
    expect(screen.getByText(/^One step failed: span b/)).toBeTruthy();
    expect(screen.queryByText('Answered')).toBeNull();
  });

  test('a refused call says so and shows where it stopped', async () => {
    server.use(route());
    await open(
      tree([
        span('a', {
          source: 'huginn',
          status: 'error',
          code: 'guard_refused',
          guards: [{ guard: 'grd_1', action: 'refuse' }],
        }),
      ]),
    );
    expect(screen.getByText('Refused at span a.')).toBeTruthy();
    expect(screen.getByText('A guard refused the request.')).toBeTruthy();
    const path = await screen.findByRole('list', { name: 'Path of the call' });
    await waitFor(() => expect(path.children[1]!.textContent).toContain('Stopped here'));
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('a trace that did not pass the gateway has no path, and nothing is said when all is well', async () => {
    await open(tree([span('a', { kind: 'tool', source: 'sdk' })]));
    expect(screen.queryByRole('list', { name: /Path of the call/ })).toBeNull();
    expect(screen.queryByText(/failed|Refused/)).toBeNull();
  });

  test('a refused call says that its question was not kept and how many calls it stands for', async () => {
    await open(
      tree([
        span('a', {
          source: 'huginn',
          status: 'error',
          code: 'ceiling_reached',
          withheld: true,
          stands_for: 240,
          input: '',
          output: '',
          media: [],
          ceiling: { kind: 'group', window: 'month' },
        }),
      ]),
    );
    // Both facts stand in the tinted part, under the sentence.
    const said = screen.getByText(/^Refused at span a/).parentElement!;
    expect(said.textContent).toContain('The question of a refused call is not kept.');
    expect(said.textContent).toContain('This trace stands for 240 refused calls.');
    // The conversation says why there is nothing, instead of that nothing was recorded.
    await waitFor(() =>
      expect(screen.getAllByText('The question of a refused call is not kept.')).toHaveLength(2),
    );
    expect(screen.queryByText('No content was recorded.')).toBeNull();
    const path = await screen.findByRole('list', { name: 'Path of the call' });
    expect(path.children[2]!.textContent).toContain('Group, per month');
  });

  test('the ceiling says what was held and what was counted', async () => {
    await open(tree([span('a', { source: 'huginn', held_credits: 420_000, credits: 100_000 })]));
    const path = await screen.findByRole('list', { name: 'Path of the call' });
    expect(path.children[2]!.textContent).toContain('$0.42 held, $0.10 counted');
    expect(screen.queryByText('The question of a refused call is not kept.')).toBeNull();
  });
});

test('its head says how it went, and its actions stand at the right', async () => {
  const good = await open(tree([span('a', { kind: 'tool', source: 'sdk' })]));
  const head = screen.getByRole('heading', { level: 1 }).parentElement!;
  expect(head.querySelector('[data-tone="success"]')!.textContent).toBe('Answered');
  // Beside the title, not in the line under it.
  expect(head.contains(screen.getByRole('button', { name: 'Copy the id' }))).toBe(false);
  good.unmount();
  await open(tree([span('a', { source: 'huginn', status: 'error', code: 'guard_refused' })]));
  expect(document.querySelector('h1 ~ p [data-tone="danger"]')!.textContent).toBe('Refused');
});

test('where the panel is closed, choosing a step opens it', async () => {
  document.documentElement.style.setProperty('--panel', '1');
  try {
    const { user } = await open(tree([span('a'), span('b', { parent: 'a' })]));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('treeitem', { name: /span b/ }));
    expect(await screen.findByRole('dialog', { name: 'The chosen step' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement!.closest('[role="tree"]')).toBeTruthy();
  } finally {
    document.documentElement.style.removeProperty('--panel');
  }
});

const without = ['heimdall', 'odin', 'saga', 'muninn'];

describe('the way from a trace into the playground', () => {
  const button = () => screen.queryByRole('button', { name: 'Open in the playground' });
  const answer = () => tree([span('a', { source: 'huginn', model_name: 'fast' })]);

  test('takes the call along', async () => {
    const { user } = await open(answer(), 'developer');
    await user.click(await screen.findByRole('button', { name: 'Open in the playground' }));
    await waitFor(() => expect(window.location.pathname).toBe('/console/playground'));
    expect(handedOver()?.messages).toEqual([{ role: 'user', content: 'secret question' }]);
    expect(handedOver()?.left).toEqual(['picture']);
  });

  test('takes the chat call, not the embedding before it', async () => {
    const embedding = span('a', {
      source: 'huginn',
      door: 'embeddings',
      model_name: 'embed',
      input: JSON.stringify({ model: 'embed', input: 'a text to embed' }),
    });
    const chat = span('b', { source: 'huginn', parent: 'a', model_name: 'fast' });
    const { user } = await open(tree([embedding, chat]), 'developer');
    await user.click(await screen.findByRole('button', { name: 'Open in the playground' }));
    await waitFor(() => expect(window.location.pathname).toBe('/console/playground'));
    expect(handedOver()?.name).toBe('fast');
    expect(handedOver()?.messages).toEqual([{ role: 'user', content: 'secret question' }]);
  });

  test('is not there without the right to choose the way of a call', async () => {
    await open(answer(), 'reader');
    expect(button()).toBeNull();
  });

  test('is not there while Huginn is off', async () => {
    server.use(
      http.get(at('/saga/v1/traces/:id'), () => HttpResponse.json(answer())),
      ticketRoute(),
    );
    await show(log, '/traces/tr1', 'developer', without);
    await screen.findByRole('tree');
    expect(button()).toBeNull();
  });
});

test('opens on the span that holds the talk, not on an empty root', async () => {
  await open(
    tree([
      span('root', { kind: 'agent', model_name: '', model: '', door: '', input: '', output: '' }),
      span('asked', { parent: 'root', kind: 'custom', door: '' }),
    ]),
  );
  expect(screen.getByRole('treeitem', { name: /span asked/ }).getAttribute('aria-selected')).toBe(
    'true',
  );
});
