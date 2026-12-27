// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { linesOf, valueOf } from './itemText';
import { difference, labelName, variablesOf } from './promptText';

const { server, log } = heimdall();
const base = '/saga/v1';
interface Sent {
  method: string;
  path: string;
  body: string;
}
let sent: Sent[] = [];
const writes = () =>
  sent.filter((one) => one.method !== 'GET').map((one) => `${one.method} ${one.path}`);
const last = () =>
  JSON.parse(sent.filter((one) => one.method !== 'GET').at(-1)?.body ?? '{}') as unknown;

const correct = {
  id: 'scc_1',
  name: 'Correct',
  type: 'boolean',
  min: null,
  max: null,
  categories: [],
  description: '',
  scored: true,
  version: 3,
};
const tone = {
  ...correct,
  id: 'scc_2',
  name: 'Tone',
  type: 'category',
  categories: ['Kind', 'Cold', 'Rude'],
  scored: false,
};
const mark = {
  ...correct,
  id: 'scc_3',
  name: 'Mark',
  type: 'number',
  min: 0,
  max: 5,
  scored: false,
};
const queue = {
  id: 'rvq_1',
  name: 'Support',
  configs: ['scc_2', 'scc_3'],
  filter: {},
  sample_percent: 10,
  enabled: true,
  items: { open: 2, done: 5, skipped: 1 },
  version: 4,
};
const taken = (id: string, words: string) => ({
  item: {
    id,
    queue: 'rvq_1',
    trace: 'trc_1',
    span: 'a',
    state: 'open',
    assignee: 'usr_1',
    claimed_until: null,
    done_by: null,
    done_at: null,
  },
  body: {
    trace: { trace: 'trc_1', root_name: 'chat' },
    spans: [
      {
        trace: 'trc_1',
        span: 'a',
        name: words,
        kind: 'call',
        at: '2026-12-20T10:00:00Z',
        door: 'openai_chat',
        level: 'content',
        content_until: '2999-01-01T00:00:00Z',
        input: JSON.stringify({ messages: [{ role: 'user', content: words }] }),
        output: '',
      },
    ],
    scores: [],
    content: true,
  },
});
const version = (number: number, content: string) => ({
  version: number,
  body: content,
  variables: [],
  config: {},
  note: '',
  made_by: 'usr_1',
  made_at: '2026-12-20T10:00:00Z',
});
const prompt = {
  name: 'greeting',
  kind: 'text',
  labels: { latest: 2, production: 1 },
  versions: 2,
  created_at: '2026-12-01T10:00:00Z',
};
const dataset = {
  id: 'dst_1',
  name: 'Questions',
  description: '',
  version: 2,
  items: 1,
  edit_version: 7,
};
const item = {
  id: 'dsi_1',
  version: 2,
  input: 'What is the capital?',
  expected: 'Paris',
  meta: {},
  from_trace: '',
  from_span: '',
  added_at: '2026-12-20T10:00:00Z',
};
const experiment = {
  id: 'exp_1',
  name: 'New model',
  dataset: 'dst_1',
  dataset_version: 2,
  target: { name: 'chat' },
  settings: {},
  judges: [],
  state: 'running',
  total: 10,
  done: 4,
  failed: 0,
  made_by: 'usr_1',
  created_at: '2026-12-20T10:00:00Z',
};

const get = (path: string, answer: () => Response) => http.get(at(base + path), answer);
const lists: Record<string, [string, object, object]> = {
  '/scores': ['/score-configs', { score_configs: [correct, tone, mark] }, { score_configs: [] }],
  '/review': ['/review-queues', { review_queues: [queue] }, { review_queues: [] }],
  '/prompts': ['/admin/prompts', { prompts: [prompt] }, { prompts: [] }],
  '/datasets': ['/datasets', { datasets: [dataset] }, { datasets: [] }],
  '/judges': ['/judges', { judges: [], key_set: true }, { judges: [], key_set: true }],
  '/experiments': [
    '/experiments',
    { experiments: [experiment], next_cursor: null },
    { experiments: [], next_cursor: null },
  ],
};

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(base)) return;
    const entry = {
      method: request.method,
      path: url.pathname.slice(base.length) + url.search,
      body: '',
    };
    sent.push(entry);
    void request
      .clone()
      .text()
      .then((body) => (entry.body = body));
  });
});
beforeEach(() => {
  sent = [];
  server.use(
    ...around(),
    ...Object.values(lists).map(([path, some]) => get(path, () => json(some))),
    get('/review-queues/rvq_1', () => json(queue)),
    get('/admin/prompts/greeting', () =>
      json({ prompt, versions: [version(2, 'Hello {{name}}'), version(1, 'Hi')] }),
    ),
    get('/datasets/dst_1', () => json(dataset)),
    get('/datasets/dst_1/items', () => json({ items: [item], version: 2, next_cursor: null })),
  );
});
afterEach(() => {
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const open = (path: string, role = 'admin') => show(log, path, role);
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe.each(Object.keys(lists))('the list %s', (path) => {
  const [route, , none] = lists[path]!;

  test('a list that fails says so, and "Try again" reads it', async () => {
    let fails = true;
    server.use(get(route, () => (fails ? failure(500, 'internal_error') : json(none))));
    const { user } = await open(path);
    await screen.findByText('internal_error', {}, { timeout: 10_000 });
    fails = false;
    await user.click(button('Try again'));
    await waitFor(() => expect(screen.queryByText('internal_error')).toBeNull());
  });

  test('empty, the one who may write is offered it, and a reader is not', async () => {
    server.use(get(route, () => json(none)));
    const view = await open(path);
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^(Add a|New exp)/ })).toHaveLength(2),
    );
    await accessible();
    expect(document.querySelectorAll('main .bg-primary')).toHaveLength(1);
    view.unmount();
    await open(path, 'reader');
    await screen.findByText(/ yet$/);
    expect(screen.queryByRole('button', { name: /^(Add|New|Edit|Delete|Remove)/ })).toBeNull();
  });
});

describe('scores', () => {
  test('a refused change keeps what was typed and says that a queue uses it', async () => {
    server.use(
      http.patch(at(`${base}/score-configs/scc_3`), () =>
        failure(409, 'version_conflict', { version: 9 }),
      ),
    );
    const { user } = await open('/scores');
    await user.click(await screen.findByRole('button', { name: 'Edit Mark' }));
    const field = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(field);
    await user.type(field, 'Points');
    await user.clear(screen.getByRole('spinbutton', { name: 'Highest value' }));
    await user.click(button('Save'));
    await screen.findByText(/Somebody else changed this/);
    expect(screen.getByDisplayValue('Points')).toBeTruthy();
    // A bound that was emptied is named, as "nothing" means "as it was".
    expect(last()).toMatchObject({ version: 3, name: 'Points', min: 0, unbounded: ['max'] });
  });

  test('the kind of a score that was given stays', async () => {
    const { user } = await open('/scores');
    await user.click(await screen.findByRole('button', { name: 'Edit Correct' }));
    expect(screen.getByRole<HTMLButtonElement>('combobox', { name: 'Kind' }).disabled).toBe(true);
  });
});

describe('review', () => {
  const next = (answers: (object | undefined)[]) =>
    http.post(at(`${base}/review-queues/rvq_1/next`), () => {
      const answer = answers.shift();
      return answer ? json(answer) : new Response(null, { status: 204 });
    });
  const done = (answer: () => Response) =>
    http.post(at(`${base}/review-queues/rvq_1/items/:item/done`), answer);

  test("shows what a program's model span holds, for an item that names no span", async () => {
    const one = taken('rvi_1', 'root');
    const [first] = one.body.spans;
    one.item.span = '';
    one.body.spans = [
      { ...first!, span: 'r', kind: 'agent', input: '', door: '' },
      { ...first!, span: 'm', kind: 'custom', name: 'asked the model', door: '' },
    ].map((span, i) => ({ ...span, model_name: i ? 'small' : '' }));
    server.use(next([one]));
    const { user } = await open('/review/rvq_1');
    await user.click(await screen.findByRole('button', { name: 'Start the review' }));
    await screen.findByRole('heading', { name: 'asked the model' });
  });

  test('a typed comment stays when the configs cannot be read again', async () => {
    server.use(next([taken('rvi_1', 'First')]));
    const { user } = await open('/review/rvq_1');
    await user.click(await screen.findByRole('button', { name: 'Start the review' }));
    await user.type(await screen.findByRole('textbox', { name: 'Comment on Tone' }), 'half');
    let asked = 0;
    server.use(get('/score-configs', () => (asked++, failure(500, 'internal_error'))));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await act(() => new Promise((done) => setTimeout(done, 100)));
    focusManager.setFocused(undefined);
    const comment = screen.getByRole<HTMLInputElement>('textbox', { name: 'Comment on Tone' });
    expect(comment.value).toBe('half');
  });

  test('by the keyboard: a number chooses, Enter is done and next, s skips', async () => {
    server.use(
      next([taken('rvi_1', 'First'), taken('rvi_2', 'Second')]),
      done(() => json({ ids: ['scr_1'] })),
      http.post(
        at(`${base}/review-queues/rvq_1/items/:item/skip`),
        () => new Response(null, { status: 204 }),
      ),
    );
    const { user } = await open('/review/rvq_1');
    await user.click(await screen.findByRole('button', { name: 'Start the review' }));
    await screen.findByRole('heading', { name: 'First' });
    // Nothing is chosen, so there is nothing to finish.
    await user.keyboard('{Enter}');
    expect(writes()).toEqual(['POST /review-queues/rvq_1/next']);
    await user.keyboard('2');
    expect(button('Cold').getAttribute('aria-pressed')).toBe('true');
    // In a comment the same keys are only letters.
    await user.type(screen.getByRole('textbox', { name: 'Comment on Tone' }), 'its 1');
    expect(button('Cold').getAttribute('aria-pressed')).toBe('true');
    screen.getByRole('heading', { name: 'First' }).focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Second' });
    expect(sent.find((one) => one.path.endsWith('/done'))).toMatchObject({
      path: '/review-queues/rvq_1/items/rvi_1/done',
      body: JSON.stringify({ scores: [{ config: 'scc_2', value: 'Cold', comment: 'its 1' }] }),
    });
    await user.keyboard('s');
    await screen.findByText('Nothing is left to review');
    expect(writes().at(-2)).toBe('POST /review-queues/rvq_1/items/rvi_2/skip');
  });

  test('a failed write keeps the answer, and a lost item offers the next one', async () => {
    let code = 500;
    server.use(
      next([taken('rvi_1', 'First'), taken('rvi_2', 'Second')]),
      done(() => failure(code, code === 500 ? 'internal_error' : 'version_conflict')),
    );
    const { user } = await open('/review/rvq_1');
    await user.click(await screen.findByRole('button', { name: 'Start the review' }));
    await user.click(await screen.findByRole('button', { name: 'Kind' }));
    await user.click(button('Done, next'));
    await screen.findByText(/internal_error/);
    expect(button('Kind').getAttribute('aria-pressed')).toBe('true');
    code = 409;
    await user.click(button('Done, next'));
    await screen.findByText(/no longer yours/);
    await user.click(button('Take the next one'));
    await screen.findByRole('heading', { name: 'Second' });
  });

  test('a number out of its bounds is not sent', async () => {
    server.use(next([taken('rvi_1', 'First')]));
    const { user } = await open('/review/rvq_1');
    await user.click(await screen.findByRole('button', { name: 'Start the review' }));
    await user.type(await screen.findByRole('spinbutton', { name: 'Mark' }), '7{Enter}');
    expect(button('Done, next')).toHaveProperty('disabled', true);
    expect(writes()).toHaveLength(1);
  });

  test('a queue that is gone leads back to the list', async () => {
    server.use(get('/review-queues/rvq_gone', () => failure(404, 'not_found')));
    await open('/review/rvq_gone');
    const back = await screen.findByRole('link', { name: 'Back to the list' });
    expect(back.getAttribute('href')).toBe('/console/review');
  });

  test('a reader sees the counts and takes nothing', async () => {
    await open('/review/rvq_1', 'reader');
    await screen.findByText(/one needs the role Developer/);
    expect(screen.queryByRole('button', { name: /Start|Edit|Delete/ })).toBeNull();
    expect(writes()).toEqual([]);
  });
});

describe('prompts', () => {
  test('the variables of a text, as the server finds them', () => {
    expect(variablesOf('{{name}} and {{ no }} {{Name}} {{name}} {{a_1}}')).toEqual(['name', 'a_1']);
    expect(variablesOf([{ role: 'user', content: 'x {{y}}' }])).toEqual(['y']);
    expect(['production', 'latest', 'v3', 'Big', ''].filter(labelName)).toEqual(['production']);
  });

  test('the lines that differ', () => {
    expect(difference('a\nb\nc', 'a\nx\nc').map((one) => one.of + one.text)).toEqual([
      'botha',
      'ab',
      'bx',
      'bothc',
    ]);
  });

  test('a label moves to the chosen version', async () => {
    server.use(
      http.put(at(`${base}/admin/prompts/greeting/labels/production`), () => json(prompt)),
    );
    const { user } = await open('/prompts/greeting');
    await user.click(await screen.findByRole('button', { name: 'Move to version 2: production' }));
    await waitFor(() =>
      expect(writes()).toEqual(['PUT /admin/prompts/greeting/labels/production']),
    );
    expect(last()).toEqual({ version: 2 });
    // The label "latest" is moved by the server alone.
    expect(screen.queryByRole('button', { name: /latest$/ })).toBeNull();
  });

  test('a new version begins from the newest, and a refusal keeps the note', async () => {
    server.use(
      http.post(at(`${base}/admin/prompts/greeting/versions`), () =>
        failure(500, 'internal_error'),
      ),
    );
    const { user } = await open('/prompts/greeting');
    await user.click(await screen.findByRole('button', { name: 'New version' }));
    const form = screen.getByRole('dialog');
    within(form).getByText('name');
    await user.type(within(form).getByRole('textbox', { name: 'Note' }), 'shorter');
    await user.click(button('Save as a new version'));
    await screen.findByText(/internal_error/);
    screen.getByDisplayValue('shorter');
    expect(last()).toEqual({ body: 'Hello {{name}}', config: {}, note: 'shorter' });
  });

  test('a reader reads the versions and changes nothing', async () => {
    await open('/prompts/greeting', 'reader');
    await screen.findByText('Hello {{name}}');
    expect(screen.queryByRole('button', { name: /^(New version|Label|Move|Remove)/ })).toBeNull();
  });
});

describe('datasets', () => {
  test('without the right to read content the items are not asked for', async () => {
    await open('/datasets/dst_1', 'reader');
    await screen.findByText(/one needs the role Developer/);
    expect(sent.some((one) => one.path.includes('/items'))).toBe(false);
  });

  test('a file of lines, and a text that is JSON', () => {
    expect(linesOf('{"input":"a"}\n\n{"input":{"x":1},"expected":"b"}\n').items).toHaveLength(2);
    expect(linesOf('{"input":"a"}\n{"question":"b"}').wrong).toBe(2);
    expect(linesOf('{"input":7}').wrong).toBe(1);
    expect(valueOf(' {"a":1} ')).toEqual({ a: 1 });
    expect(valueOf('{no json')).toBe('{no json');
  });

  test('a failed write keeps the question', async () => {
    server.use(http.post(at(`${base}/datasets/dst_1/items`), () => failure(500, 'internal_error')));
    const { user } = await open('/datasets/dst_1');
    await user.click(await screen.findByRole('button', { name: 'Add items' }));
    await user.type(screen.getByRole('textbox', { name: 'Question' }), 'Who?');
    await user.click(button('Add 1 item'));
    await screen.findByText(/internal_error/);
    screen.getByDisplayValue('Who?');
    expect(last()).toEqual({ items: [{ input: 'Who?' }] });
  });

  test('an old version is only looked at', async () => {
    await open('/datasets/dst_1?version=1');
    await screen.findByRole('button', { name: 'What is the capital?' });
    expect(sent.some((one) => one.path.includes('/items?version=1'))).toBe(true);
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull();
  });
});

describe('experiments and judges', () => {
  test('without the key the page says that judges are off', async () => {
    server.use(get('/judges', () => json({ judges: [], key_set: false })));
    await open('/judges');
    await screen.findByText(/no key is set/);
  });

  test('a running experiment is asked for again, and no longer when it has ended', async () => {
    let asked = 0;
    server.use(
      get('/experiments/exp_1', () => {
        asked += 1;
        return json(
          asked > 1
            ? { ...experiment, state: 'finished', done: 10, rows: [], next_cursor: null }
            : { ...experiment, rows: [], next_cursor: null },
        );
      }),
    );
    await open('/experiments/exp_1');
    await screen.findByText('4 of 10 items are done');
    await screen.findByText('10 of 10 items are done', {}, { timeout: 8000 });
    const then = asked;
    await new Promise((resolve) => setTimeout(resolve, 4000));
    expect(asked).toBeLessThanOrEqual(then + 1);
  }, 20_000);

  test('a reader cannot stop it', async () => {
    server.use(
      get('/experiments/exp_1', () => json({ ...experiment, rows: [], next_cursor: null })),
    );
    await open('/experiments/exp_1', 'reader');
    await screen.findByText('4 of 10 items are done');
    expect(screen.queryByRole('button', { name: /^(Stop|Delete)/ })).toBeNull();
  });
});

const without = ['heimdall', 'odin', 'saga', 'muninn'];

describe('the way from a prompt version into the playground', () => {
  const link = () => screen.queryByRole('link', { name: 'Open in the playground' });
  const shown = () => screen.findByRole('button', { name: 'Move to version 2: production' });

  test('is a link that names the prompt and the version', async () => {
    await open('/prompts/greeting', 'developer');
    const found = await screen.findByRole('link', { name: 'Open in the playground' });
    expect(found.getAttribute('href')).toBe('/console/playground?prompt=greeting&version=2');
  });

  test('is not there without the right to choose the way of a call', async () => {
    await open('/prompts/greeting', 'reader');
    await screen.findByText(/Version 2/, { selector: 'h2' });
    expect(link()).toBeNull();
  });

  test('is not there while Huginn is off', async () => {
    await show(log, '/prompts/greeting', 'developer', without);
    await shown();
    expect(link()).toBeNull();
  });
});
