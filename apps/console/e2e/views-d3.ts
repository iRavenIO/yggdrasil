// The views of traces, quality, prompts and data. See views.ts.
import { expect, type Page } from '@playwright/test';

import type { View } from './views';

const qNow = new Date('2026-12-24T09:42:00Z');
const ago = (hours: number) => new Date(qNow.getTime() - hours * 3_600_000).toISOString();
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
const quality: Record<string, unknown> = {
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
const inMain = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name }).first().click();
};
const form = (name: string | RegExp) => async (page: Page) => {
  await inMain(name)(page);
  await expect(page.getByRole('dialog')).toBeVisible();
};
const review = async (page: Page) => {
  await inMain('Start the review')(page);
  await expect(page.getByRole('heading', { name: 'support-reply' })).toBeFocused();
};

const day = '2026-12-20T09:30:00.000Z';
const templateVersion = (number: number, state: string, more: object = {}) => ({
  version: number,
  state,
  made_by: 'usr_1',
  made_at: day,
  activated_at: state === 'draft' ? null : day,
  spaces_done: state === 'draft' ? 0 : 214,
  spaces_failed: state === 'draft' ? 0 : 2,
  revision: `rev-${number}`,
  steps: [
    { step: 'folder', path: 'notes' },
    { step: 'folder', path: 'letters' },
  ],
  ...more,
});
const template = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  for: 'user',
  is_default: false,
  in_use: true,
  version: 1,
  created_at: day,
  updated_at: day,
  versions: [templateVersion(2, 'draft'), templateVersion(1, 'active')],
  ...more,
});
const templates = [
  template('tpl_1', 'Standard', { is_default: true }),
  template('tpl_2', 'Team handbook', { for: 'shared', versions: [templateVersion(1, 'active')] }),
];
const templateAnswers = {
  '/muninn/v1/admin/templates': { templates },
  '/muninn/v1/admin/templates/tpl_1': templates[0],
  '/muninn/v1/admin/templates/tpl_1/versions': { versions: templates[0]!.versions },
  '/muninn/v1/admin/templates/tpl_1/versions/1/failed': {
    failed: [{ user: 'usr_9', reason: 'The space could not be read.' }],
  },
  '/odin/v1/settings/muninn.templates.publish_rate': { value: 20 },
  '/muninn/v1/admin/spaces': {
    spaces: [{ user: 'usr_9', files: 3, bytes: 2048, changed_at: null }],
    next_cursor: null,
  },
};
const spacePage = (spaces: object[]) => ({ spaces, next_cursor: null });
const spaceRows = [
  { user: 'usr_9', files: 1204, bytes: 48_000_000, changed_at: day },
  { user: 'usr_1', files: 3, bytes: 2048, changed_at: day },
  { user: 'usr_2', files: 0, bytes: 0, changed_at: null },
];
const adminView = (n: number, kind: string, title: string, more: object = {}) => ({
  id: `viw_${n}`,
  position: n * 10,
  title: { en: title },
  description: { en: 'What a person sees in their safe.' },
  icon: 'folder',
  kind,
  source: kind === 'table' ? { file: 'customers.db', table: 'customers' } : { folder: 'notes' },
  config: {},
  visible_to: 'all',
  can_edit: true,
  enabled: true,
  min_template_version: 0,
  version: 1,
  created_at: day,
  updated_at: day,
  ...more,
});
const sections = [
  adminView(1, 'notes', 'Notes'),
  adminView(2, 'files', 'Letters', { enabled: false, visible_to: ['grp_1'] }),
  adminView(3, 'table', 'Customers', { visible_to: [] }),
];
const playground = {
  '/huginn/v1/models': { data: [{ id: 'support-reply' }, { id: 'judge-small' }] },
  '/huginn/v1/admin/names': quality['/huginn/v1/admin/names'],
  '/huginn/v1/usage/calls': only('rows', [{ call: 'cal_1', credits: 2500 }]),
  '/saga/v1/admin/prompts': quality[`${v1}/admin/prompts`],
};
/** Writes one message and sends it; the answer comes as a stream. */
const answered = async (page: Page) => {
  await page.route('**/huginn/v1/chat/completions', (one) =>
    one.fulfill({
      headers: { 'content-type': 'text/event-stream', 'odin-call-id': 'cal_1' },
      body: 'data: {"choices":[{"delta":{"content":"Your parcel comes tomorrow."}}]}\n\ndata: [DONE]\n\n',
    }),
  );
  await page.getByRole('textbox', { name: 'Text of message 1' }).fill('Where is my parcel?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your parcel comes tomorrow.')).toBeVisible();
};

const token = 'a'.repeat(43);
const shared = {
  trace: tree.trace,
  spans: [{ ...span, media: [], cut: [] }],
  scores: [],
  content: true,
  expires_at: '2027-01-01T00:00:00Z',
};
const sharedTrace = (name: string, more: object = {}): View => ({
  no: 'Q12',
  name,
  path: `/shared-trace#${token}`,
  with: { [`/saga/shared/${token}`]: shared },
  bare: true,
  ...more,
});

/** A page of a list or of one thing: filled, empty, loading and failed. */
const states = (
  no: string,
  name: string,
  path: string,
  filled: object,
  none: object,
  of: RegExp,
): View[] => [
  { no, name, path, with: filled as Record<string, unknown>, widths: true },
  { no, name: `${name}-empty`, path, with: { ...filled, ...none } },
  {
    no,
    name: `${name}-loading`,
    path,
    with: filled as Record<string, unknown>,
    trouble: 'loading',
    of,
  },
  {
    no,
    name: `${name}-failed`,
    path,
    with: filled as Record<string, unknown>,
    trouble: 'failed',
    of,
  },
];
const saga = (path: string) => new RegExp(`/saga/v1/${path}(\\?|$)`);
const muninn = (path: string) => new RegExp(`/muninn/v1/admin/${path}(\\?|$)`);
const q = quality as Record<string, unknown>;

export const viewsD3: View[] = [
  ...states(
    'Q01',
    'review-queues',
    '/review',
    q,
    { [`${v1}/review-queues`]: only('review_queues', []) },
    saga('review-queues'),
  ),
  { no: 'Q02', name: 'review-queue', path: '/review/rvq_1', with: q },
  {
    no: 'Q02',
    name: 'review-item',
    path: '/review/rvq_1',
    with: q,
    widths: true,
    opens: async (page) => {
      await review(page);
      await page.keyboard.press('1');
    },
  },
  ...states(
    'Q03',
    'scores',
    '/scores',
    q,
    { [`${v1}/score-configs`]: only('score_configs', []) },
    saga('score-configs'),
  ),
  { no: 'Q03', name: 'score-form', path: '/scores', with: q, opens: form('Edit Usefulness') },
  {
    no: 'C88',
    name: 'step-scores',
    path: '/traces/trc_1',
    with: q,
    opens: async (page) => {
      const step = page.getByRole('button', { name: 'The chosen step' });
      if (await step.isVisible()) await step.click();
      await page.getByRole('tab', { name: 'Scores' }).click();
    },
  },
  ...states(
    'Q04',
    'prompts',
    '/prompts',
    q,
    { [`${v1}/admin/prompts`]: only('prompts', []) },
    saga('admin/prompts'),
  ),
  { no: 'Q04', name: 'prompt-form', path: '/prompts', with: q, opens: form('Add a prompt') },
  { no: 'Q05', name: 'prompt', path: '/prompts/support-greeting', with: q, widths: true },
  { no: 'Q05', name: 'prompt-compared', path: '/prompts/support-greeting?with=2', with: q },
  {
    no: 'Q05',
    name: 'prompt-version-form',
    path: '/prompts/support-greeting',
    with: q,
    opens: form('New version'),
  },
  ...states(
    'Q06',
    'datasets',
    '/datasets',
    q,
    { [`${v1}/datasets`]: only('datasets', []) },
    saga('datasets'),
  ),
  { no: 'Q07', name: 'dataset', path: '/datasets/dst_1', with: q, widths: true },
  ...states(
    'Q08',
    'experiments',
    '/experiments',
    q,
    { [`${v1}/experiments`]: only('experiments', []) },
    saga('experiments'),
  ),
  { no: 'Q09', name: 'experiment', path: '/experiments/exp_1', with: q, widths: true },
  {
    no: 'Q09',
    name: 'experiments-compared',
    path: '/experiments/compare?ids=exp_1,exp_2',
    with: q,
    widths: true,
  },
  ...states(
    'Q10',
    'judges',
    '/judges',
    q,
    { [`${v1}/judges`]: { ...only('judges', []), key_set: false } },
    saga('judges'),
  ),
  { no: 'Q11', name: 'playground', path: '/playground', with: playground, widths: true },
  {
    no: 'Q11',
    name: 'playground-answered',
    path: '/playground',
    with: playground,
    opens: answered,
  },
  sharedTrace('shared-trace', { widths: true }),
  sharedTrace('shared-trace-gone', { with: {} }),
  sharedTrace('shared-trace-loading', { trouble: 'loading', of: /\/saga\/shared\// }),
  sharedTrace('shared-trace-failed', { trouble: 'failed', of: /\/saga\/shared\// }),
  ...states(
    'Q13',
    'spaces',
    '/spaces',
    { '/muninn/v1/admin/spaces': spacePage(spaceRows) },
    { '/muninn/v1/admin/spaces': spacePage([]) },
    muninn('spaces'),
  ),
  ...states(
    'Q14',
    'templates',
    '/templates',
    templateAnswers,
    { '/muninn/v1/admin/templates': { templates: [] } },
    muninn('templates'),
  ),
  { no: 'Q15', name: 'template', path: '/templates/tpl_1', with: templateAnswers, widths: true },
  ...states(
    'Q16',
    'safe-design',
    '/safe-design',
    { '/muninn/v1/admin/views': { views: sections } },
    { '/muninn/v1/admin/views': { views: [] } },
    muninn('views'),
  ),
  {
    no: 'C53',
    name: 'sessions-empty',
    path: '/sessions',
    with: { '/saga/v1/sessions': only('sessions', []) },
  },
  {
    no: 'C53',
    name: 'sessions-loading',
    path: '/sessions',
    trouble: 'loading',
    of: saga('sessions'),
  },
  {
    no: 'C53',
    name: 'sessions-failed',
    path: '/sessions',
    trouble: 'failed',
    of: saga('sessions'),
  },
  {
    no: 'C54',
    name: 'session-failed',
    path: '/sessions/ses_1',
    trouble: 'failed',
    of: saga('sessions/ses_1'),
  },
  {
    no: 'C55',
    name: 'space-failed',
    path: '/spaces/usr_9',
    trouble: 'failed',
    of: /\/muninn\/v1\/spaces\/usr_9$/,
  },
  { no: 'C169', name: 'shared-remove', path: '/shared/spc_1', opens: form(/^Remove/) },
];
