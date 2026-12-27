// Scores, review, prompts, datasets, judges and experiments in Chromium: nothing is wider than the page
// on a phone, axe finds nothing in light or dark, and a review goes by the keyboard alone. Every call is
// invented. PICTURES names a folder for pictures.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const folder = process.env['PICTURES'];

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' });
test.setTimeout(240_000);

const now = new Date('2026-12-24T10:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const only = (name: string, rows: unknown[]) => ({ [name]: rows, next_cursor: null });

const config = (id: string, name: string, more: object) => ({
  id,
  name,
  type: 'category',
  min: null,
  max: null,
  categories: [],
  description: '',
  scored: false,
  version: 1,
  ...more,
});
const configs = [
  config('scc_1', 'Correct', {
    type: 'boolean',
    description: 'Is what the answer says true?',
    scored: true,
  }),
  config('scc_2', 'Tone', {
    categories: ['Friendly', 'Neutral', 'Cold', 'Rude'],
    description: 'How the answer sounds to a customer.',
  }),
  config('scc_3', 'Usefulness', {
    type: 'number',
    min: 0,
    max: 5,
    description: '0 helps nobody, 5 solves the question.',
  }),
];
const queue = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  configs: ['scc_1', 'scc_2', 'scc_3'],
  filter: { name: ['support-reply'], status: 'ok' },
  sample_percent: 10,
  enabled: true,
  items: { open: 42, done: 318, skipped: 7 },
  version: 3,
  ...more,
});
const queues = [
  queue('rvq_1', 'Support answers'),
  queue('rvq_2', 'Refunds over 500 euro', {
    sample_percent: 0,
    items: { open: 3, done: 11, skipped: 0 },
  }),
  queue('rvq_3', 'Old model', { enabled: false, items: { open: 0, done: 1204, skipped: 36 } }),
];
const chat = {
  messages: [
    { role: 'system', content: 'You answer customers of a parcel service. Be short and kind.' },
    { role: 'user', content: 'My parcel was due on Tuesday. Where is it now?' },
  ],
};
const answer = {
  choices: [
    {
      message: {
        role: 'assistant',
        content:
          'I am sorry about the delay. Your parcel is at the depot in Utrecht and comes tomorrow between 9 and 12.',
      },
    },
  ],
};
const span = {
  tenant: 'dep_1',
  trace: 'trc_1',
  span: 'spn_1',
  parent: '',
  session: '',
  kind: 'call',
  name: 'support-reply',
  source: 'huginn',
  at: ago(2),
  ms: 1840,
  first_ms: 320,
  status: 'ok',
  code: '',
  user: 'usr_9',
  groups: [],
  key: '',
  client: 'cli_1',
  caller: 'app',
  model_name: 'support-reply',
  model: 'small-model',
  provider: 'prv_1',
  route: 'rte_1',
  door: 'openai_chat',
  rule: '',
  policy: 'priority',
  cached: false,
  stream: true,
  prompt_name: 'support-greeting',
  prompt_version: 3,
  usage: {},
  credits: 1200,
  guard_credits: 0,
  tags: {},
  meta: {},
  level: 'content',
  written_at: ago(2),
  content_until: '2999-01-01T00:00:00Z',
  row_until: '2999-01-01T00:00:00Z',
  held_credits: 0,
  withheld: false,
  stands_for: 1,
  input: JSON.stringify(chat),
  output: JSON.stringify(answer),
};
const score = (id: string, more: object) => ({
  id,
  trace: 'trc_1',
  span: 'spn_1',
  config: 'scc_1',
  name: 'Correct',
  value_number: 1,
  value_text: '',
  source: 'review',
  author: 'usr_1',
  app: '',
  judge: '',
  at: ago(1),
  ...more,
});
const tree = {
  trace: {
    trace: 'trc_1',
    root_name: 'support-reply',
    root_kind: 'call',
    first_at: ago(2),
    last_at: ago(2),
    ms: 1840,
    spans: 1,
    calls: 1,
    errors: 0,
    credits: 1200,
    input_token: 210,
    output_token: 34,
    user: 'usr_9',
    session: '',
    tags: {},
    models: ['small-model'],
    names: ['support-reply'],
    scores: [],
  },
  spans: [span],
  scores: [
    score('scr_1', { comment: 'The depot is right.' }),
    score('scr_2', {
      config: '',
      name: 'thumb',
      value_number: 0.8,
      source: 'user',
      author: 'usr_9',
      app: 'cli_1',
    }),
  ],
  content: true,
};
const taken = (id: string) => ({
  item: {
    id,
    queue: 'rvq_1',
    trace: 'trc_1',
    span: 'spn_1',
    state: 'open',
    assignee: 'usr_1',
    claimed_until: ago(-0.25),
    done_by: null,
    done_at: null,
  },
  body: tree,
});
const version = (number: number, lines: string[], more: object = {}) => ({
  version: number,
  body: [
    { role: 'system', content: lines.join('\n') },
    { role: 'user', content: '{{question}}' },
  ],
  variables: ['company', 'question'],
  config: { temperature: 0.2 },
  note: '',
  made_by: 'usr_1',
  made_at: ago(24 * (4 - number)),
  ...more,
});
const versions = [
  version(
    3,
    [
      'You answer customers of {{company}}.',
      'Be short and kind.',
      'Say what happens next.',
      'Never promise a day that is not in the facts.',
    ],
    { note: 'No more promised days.' },
  ),
  version(2, [
    'You answer customers of {{company}}.',
    'Be short and kind.',
    'Say what happens next.',
  ]),
  version(1, ['You answer customers of {{company}}.', 'Be kind.']),
];
const prompt = {
  name: 'support-greeting',
  kind: 'chat',
  labels: { latest: 3, production: 2, 'test-group': 3 },
  versions: 3,
  created_at: ago(900),
};
const dataset = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  description: 'Questions of customers with the answer the team agreed on.',
  version: 4,
  items: 128,
  edit_version: 1,
  ...more,
});
const items = [
  ['Where is my parcel?', 'At the depot. It comes tomorrow between 9 and 12.'],
  ['How do I send back a pair of shoes?', 'With the label in the box, within 30 days.'],
  [chat, 'Your parcel is at the depot in Utrecht.'],
  ['Can I change the address after I ordered?', null],
].map(([input, expected], n) => ({
  id: `dsi_${n}`,
  version: 1 + n,
  input,
  expected,
  meta: n === 0 ? { language: 'en' } : {},
  from_trace: n === 2 ? 'trc_1' : '',
  from_span: n === 2 ? 'spn_1' : '',
  added_at: ago(24 * n),
}));
const judge = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  model_name: 'judge-small',
  instruction: 'Say whether the answer is true to the facts in the conversation.',
  config: 'scc_1',
  filter: { name: ['support-reply'] },
  sample_percent: 5,
  enabled: true,
  paused_until: null,
  version: 1,
  ...more,
});
const experiment = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  dataset: 'dst_1',
  dataset_version: 4,
  target: { name: 'support-reply', prompt: { name: 'support-greeting', version: 3 } },
  settings: { temperature: 0.2 },
  judges: ['jdg_1'],
  state: 'finished',
  total: 128,
  done: 128,
  failed: 2,
  made_by: 'usr_1',
  created_at: ago(5),
  ...more,
});
const rows = Array.from({ length: 6 }, (_, n) => ({
  item: `dsi_${n}`,
  trace: n === 4 ? '' : `trc_01JFX${n}`,
  output: n === 4 ? '' : 'Your parcel is at the depot. It comes tomorrow.',
  ms: 900 + n * 130,
  credits: 1100 + n,
  error: n === 4 ? 'call_failed' : '',
  scores: n === 4 ? [] : [{ name: 'Correct', value: n % 3 > 0 }],
  at: ago(4),
}));
const averages = [
  { name: 'Correct', average: 0.92, count: 126 },
  { name: 'Usefulness', average: 4.1, count: 126 },
];

const v1 = '/saga/v1';
const answers: Record<string, unknown> = {
  '/odin/v1/install': { state: 'installed', version: '1' },
  '/odin/v1/brand': { name: 'Made up', logo_url: '' },
  '/odin/v1/alerts': only('alerts', []),
  '/heimdall/v1/users/usr_1': { id: 'usr_1', display_name: 'Ada Berg', email: 'ada@example.com' },
  '/heimdall/v1/users/usr_9': { id: 'usr_9', display_name: 'Milan Smit', email: 'm@example.com' },
  '/heimdall/v1/clients': { clients: [{ id: 'cli_1', name: 'Help desk' }] },
  '/huginn/v1/admin/names': only('names', [
    { id: 'nam_1', name: 'support-reply', enabled: true, models: [], policy: 'priority' },
    { id: 'nam_2', name: 'judge-small', enabled: true, models: [], policy: 'priority' },
  ]),
  [`${v1}/score-configs`]: only('score_configs', configs),
  [`${v1}/scores`]: { ids: ['scr_3'] },
  [`${v1}/review-queues`]: only('review_queues', queues),
  [`${v1}/review-queues/rvq_1`]: queues[0],
  [`${v1}/review-queues/rvq_1/next`]: taken('rvi_1'),
  [`${v1}/review-queues/rvq_1/items/rvi_1/done`]: { ids: ['scr_4'] },
  [`${v1}/traces/trc_1`]: tree,
  [`${v1}/admin/prompts`]: only('prompts', [
    prompt,
    { ...prompt, name: 'refund-letter', kind: 'text', labels: { latest: 1 }, versions: 1 },
    { ...prompt, name: 'summary', labels: {}, versions: 0 },
  ]),
  [`${v1}/admin/prompts/support-greeting`]: { prompt, versions },
  [`${v1}/admin/prompts/support-greeting/compare`]: {
    a: { version: versions[1], scores: [{ name: 'Correct', average: 0.88, count: 402 }] },
    b: { version: versions[0], scores: averages },
  },
  [`${v1}/datasets`]: only('datasets', [
    dataset('dst_1', 'Support questions'),
    dataset('dst_2', 'Refunds', { description: '', items: 41, version: 1 }),
  ]),
  [`${v1}/datasets/dst_1`]: dataset('dst_1', 'Support questions'),
  [`${v1}/datasets/dst_1/items`]: { ...only('items', items), version: 4 },
  [`${v1}/judges`]: {
    ...only('judges', [
      judge('jdg_1', 'Truth'),
      judge('jdg_2', 'Tone of voice', { config: 'scc_2', enabled: false }),
      judge('jdg_3', 'Usefulness', { config: 'scc_3', paused_until: '2999-01-01T00:00:00Z' }),
    ]),
    key_set: true,
  },
  [`${v1}/experiments`]: only('experiments', [
    experiment('exp_1', 'New prompt, small model', { state: 'running', done: 57, failed: 1 }),
    experiment('exp_2', 'Old prompt, small model'),
    experiment('exp_3', 'New prompt, large model', { state: 'stopped', done: 12, failed: 0 }),
  ]),
  [`${v1}/experiments/exp_1`]: {
    ...experiment('exp_1', 'New prompt, small model', { state: 'running', done: 57, failed: 1 }),
    ...only('rows', rows),
  },
  [`${v1}/experiments/compare`]: {
    experiments: [
      {
        id: 'exp_1',
        name: 'New prompt',
        scores: averages,
        credits: 140_800,
        ms: 1240,
        rows: 128,
        errors: 2,
      },
      {
        id: 'exp_2',
        name: 'Old prompt',
        scores: [
          { name: 'Correct', average: 0.85, count: 127 },
          { name: 'Usefulness', average: 3.7, count: 127 },
        ],
        credits: 131_200,
        ms: 1190,
        rows: 128,
        errors: 1,
      },
    ],
    differ: [
      {
        item: 'dsi_0',
        scores: {
          exp_1: [{ name: 'Correct', value: true }],
          exp_2: [{ name: 'Correct', value: false }],
        },
      },
      { item: 'dsi_3', scores: { exp_1: [{ name: 'Correct', value: true }], exp_2: [] } },
    ],
  },
};

const long =
  'Answers of the night shift about parcels that crossed a border and came back, second team';
const press = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name }).first().click();
};
const dialog = (name: string | RegExp) => async (page: Page) => {
  await press(name)(page);
  await expect(page.getByRole('dialog')).toBeVisible();
};
interface View {
  name: string;
  path: string;
  opens?: (page: Page) => Promise<void>;
  with?: Record<string, unknown>;
  role?: string;
  trouble?: 'failed' | 'loading';
  /** A state or a dialog: one picture for each theme. */
  once?: boolean;
}
const start = press('Start the review');
/** The keys work from the moment the answer is there. */
const taking = async (page: Page) => {
  await start(page);
  await expect(page.getByRole('heading', { name: 'support-reply' })).toBeFocused();
};
const views: View[] = [
  { name: 'review-queues', path: '/review' },
  { name: 'review-queue', path: '/review/rvq_1' },
  {
    name: 'review-item',
    path: '/review/rvq_1',
    opens: async (page) => {
      await taking(page);
      await page.keyboard.press('1');
    },
  },
  { name: 'scores', path: '/scores' },
  {
    name: 'trace-scores',
    path: '/traces/trc_1',
    opens: async (page) => {
      // Between the phone and the wide window the chosen step is behind its button.
      const step = page.getByRole('button', { name: 'The chosen step' });
      if (await step.isVisible()) await step.click();
      await page.getByRole('tab', { name: 'Scores' }).click();
      await expect(page.getByText('The depot is right.')).toBeVisible();
    },
  },
  { name: 'prompts', path: '/prompts' },
  { name: 'prompt', path: '/prompts/support-greeting' },
  { name: 'prompt-compared', path: '/prompts/support-greeting?with=2' },
  { name: 'datasets', path: '/datasets' },
  { name: 'dataset', path: '/datasets/dst_1' },
  { name: 'judges', path: '/judges' },
  { name: 'experiments', path: '/experiments' },
  { name: 'experiment', path: '/experiments/exp_1' },
  { name: 'experiments-compared', path: '/experiments/compare?ids=exp_1,exp_2' },

  { name: 'review-queue-form', path: '/review', opens: dialog('Add a queue'), once: true },
  { name: 'review-queue-reader', path: '/review/rvq_1', role: 'reader', once: true },
  {
    name: 'review-nothing-left',
    path: '/review/rvq_1',
    with: { [`${v1}/review-queues/rvq_1/next`]: undefined },
    opens: async (page) => {
      await page.route('**/review-queues/rvq_1/next', (one) => one.fulfill({ status: 204 }));
      await start(page);
      await expect(page.getByText('Nothing is left to review')).toBeVisible();
    },
    once: true,
  },
  {
    name: 'review-lost',
    path: '/review/rvq_1',
    opens: async (page) => {
      await page.route('**/items/rvi_1/done', (one) =>
        one.fulfill({
          status: 409,
          json: { error: { code: 'version_conflict', message: 'Changed.', request_id: 'rqs_1' } },
        }),
      );
      await taking(page);
      await page.keyboard.press('1');
      await page.keyboard.press('Enter');
      await expect(page.getByText(/no longer yours/)).toBeVisible();
    },
    once: true,
  },
  { name: 'score-form', path: '/scores', opens: dialog('Edit Usefulness'), once: true },
  {
    name: 'review-queues-long',
    path: '/review',
    with: { [`${v1}/review-queues`]: only('review_queues', [queue('rvq_1', long), ...queues]) },
    once: true,
  },
  { name: 'prompt-form', path: '/prompts', opens: dialog('Add a prompt'), once: true },
  {
    name: 'prompt-version-form',
    path: '/prompts/support-greeting',
    opens: dialog('New version'),
    once: true,
  },
  {
    name: 'prompt-label-form',
    path: '/prompts/support-greeting',
    opens: dialog(/^Label version/),
    once: true,
  },
  { name: 'dataset-add-items', path: '/datasets/dst_1', opens: dialog('Add items'), once: true },
  {
    name: 'dataset-item',
    path: '/datasets/dst_1',
    opens: dialog('Where is my parcel?'),
    once: true,
  },
  {
    name: 'dataset-add-from-calls',
    path: '/datasets/dst_1',
    opens: dialog('Add from calls'),
    once: true,
  },
  { name: 'judge-form', path: '/judges', opens: dialog('Edit Truth'), once: true },
  {
    name: 'judges-no-key',
    path: '/judges',
    with: { [`${v1}/judges`]: { ...only('judges', []), key_set: false } },
    once: true,
  },
  { name: 'experiment-form', path: '/experiments', opens: dialog('New experiment'), once: true },
  ...(
    [
      ['review', 'review_queues', '/review-queues'],
      ['scores', 'score_configs', '/score-configs'],
      ['prompts', 'prompts', '/admin/prompts'],
      ['datasets', 'datasets', '/datasets'],
    ] as const
  ).flatMap(([page, list, route]): View[] => [
    {
      name: `${page}-empty`,
      path: `/${page}`,
      with: { [v1 + route]: only(list, []) },
      once: true,
    },
    { name: `${page}-failed`, path: `/${page}`, trouble: 'failed', once: true },
  ]),
  { name: 'review-loading', path: '/review', trouble: 'loading', once: true },
];

async function open(page: Page, view: View) {
  await page.clock.setFixedTime(now);
  await signIn(page, console_.origin, view.role ?? 'admin', { ...answers, ...view.with });
  if (view.trouble) {
    await page.route(/\/saga\/v1\//, (one) =>
      view.trouble === 'failed'
        ? one.fulfill({
            status: 500,
            json: {
              error: {
                code: 'internal_error',
                message: 'Something went wrong.',
                request_id: 'rqs_01JFW3',
              },
            },
          })
        : undefined,
    );
  }
  await page.goto(`${console_.origin}/console${view.path}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (view.trouble === 'failed') {
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 30_000 });
  }
  if (!view.trouble) await page.waitForLoadState('networkidle');
  await view.opens?.(page);
}

async function sound(page: Page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => {
    const all = await (
      window as unknown as {
        axe: {
          run: () => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
        };
      }
    ).axe.run();
    return all.violations.map((one) => `${one.id}: ${one.nodes[0]?.html.slice(0, 200)}`);
  });
  expect(found).toEqual([]);
}

const sizes = { desktop: [1280, 820], tablet: [768, 1024], phone: [390, 844] } as const;
for (const view of views) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${view.name} ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      for (const [size, [width, height]] of Object.entries(sizes)) {
        await page.setViewportSize({ width, height });
        await open(page, view);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          size,
        ).toBeLessThanOrEqual(0);
        if (!view.trouble && size !== 'tablet') await sound(page);
        // A state is seen wide in light and on a phone in dark.
        const wanted = view.once
          ? size === (theme === 'light' ? 'desktop' : 'phone')
          : size !== 'tablet';
        if (folder && wanted) {
          await page.screenshot({
            path: join(folder, `${view.name}-${theme}-${size}.png`),
            fullPage: true,
            animations: 'disabled',
          });
        }
      }
    });
  }
}

test('a review by the keyboard alone', async ({ page }) => {
  await open(page, { name: '', path: '/review/rvq_1' });
  const sent: string[] = [];
  page.on('request', (one) => {
    if (one.method() === 'POST')
      sent.push(`${new URL(one.url()).pathname} ${one.postData() ?? ''}`);
  });
  const begin = page.getByRole('button', { name: 'Start the review' });
  for (let n = 0; n < 60 && !(await begin.evaluate((one) => one === document.activeElement)); n++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'support-reply' })).toBeFocused();
  // The first number is for the first score, the second for the next one.
  await page.keyboard.press('2');
  await page.keyboard.press('3');
  await expect(page.getByRole('button', { name: 'No', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Enter');
  await expect
    .poll(() => sent.find((one) => one.includes('/done')))
    .toBe(
      `${v1}/review-queues/rvq_1/items/rvi_1/done ${JSON.stringify({
        scores: [
          { config: 'scc_1', value: false },
          { config: 'scc_2', value: 'Cold' },
        ],
      })}`,
    );
});
