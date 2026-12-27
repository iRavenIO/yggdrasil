// Every view of the console that is looked at, with the made-up answers it is drawn from, and how a
// view is opened. views.spec.ts measures them and before.spec.ts takes their pictures. It needs no
// stack. A new view is an entry here, or in views-d2.ts and views-d3.ts.
import { expect, type Page } from '@playwright/test';

import { accessViews } from './access-views';
import { signIn } from './signed-in';
import { viewsD2 } from './views-d2';
import { viewsD3 } from './views-d3';
import { pagesB } from './views-pages-b';

export const now = new Date('2026-12-24T09:42:00Z');
const H = 3_600_000;
const ago = (hours: number) => new Date(now.getTime() - hours * H).toISOString();
const at = ago(20);
const only = (list: string, items: object[]) => ({ [list]: items, next_cursor: null });

const person = (id: string, name: string, more: object = {}) => ({
  id,
  email: `${name.split(' ')[0]!.toLowerCase()}@northwind.example`,
  email_verified: true,
  display_name: name,
  locale: null,
  status: 'active',
  role: 'developer',
  groups: ['grp_1'],
  attributes: { team: 'Support' },
  sign_in: { password: true, passkeys: 1, providers: [], totp: false },
  created_at: ago(900),
  last_signin_at: ago(3),
  version: 1,
  ...more,
});
const people = [
  person('usr_1', 'Ada Bakker', { role: 'owner' }),
  person('usr_9', 'Jonas Vermeer'),
  person('usr_2', 'Mira Jansen', { status: 'suspended', role: null }),
];
const key = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  hint: 'odk_...7f3a',
  owner: 'usr_9',
  owner_user: 'usr_9',
  created_by: 'usr_1',
  scopes: ['huginn.call'],
  created_at: ago(700),
  expires_at: null,
  last_used_at: ago(1),
  last_used_on: '2026-12-24',
  revoked_at: null,
  ...more,
});
const keys = [
  key('key_1', 'ticket-importer'),
  key('key_2', 'build server', { scopes: ['heimdall.members.write'] }),
];
const model = (id: string, slug: string) => ({
  id,
  slug,
  doors: ['openai_chat'],
  context_tokens: 200_000,
  output_tokens: 8000,
  policy: 'priority',
  retries: 1,
  weights_version: 1,
  enabled: true,
  version: 1,
});
const route = (n: number, provider: string) => ({
  id: `rte_${n}`,
  model_id: n === 3 ? 'mdl_2' : 'mdl_1',
  provider_id: provider,
  upstream_model: `large-${n}`,
  priority: n,
  weight: 50,
  enabled: true,
  version: 1,
});
const provider = (id: string, name: string) => ({
  id,
  driver: 'openai',
  name,
  base_url: 'https://api.example.test/v1',
  has_secret: true,
  options: {},
  rpm: null,
  tpm: null,
  budget_credits: null,
  budget_window: null,
  enabled: true,
  version: 1,
});
const price = (n: number, unit: string, credits: number) => ({
  id: `prc_${n}${unit}`,
  provider_id: 'prv_1',
  upstream_model: `large-${n}`,
  unit,
  credits,
  per: 1_000_000,
  tier_from: 0,
  valid_from: '2026-01-01T00:00:00Z',
});
const name = (id: string, says: string, policy: string) => ({
  id,
  name: says,
  policy,
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 3600,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 1,
  models: [
    { model: 'mdl_1', priority: 1, weight: 60 },
    { model: 'mdl_2', priority: 2, weight: 40 },
  ],
});
const health = (n: number, more: object) => ({
  route: `rte_${n}`,
  model: n === 3 ? 'mdl_2' : 'mdl_1',
  provider: n === 2 ? 'prv_2' : 'prv_1',
  state: 'closed',
  open_until: null,
  ttfb_ms: 320,
  total_ms: 1900,
  ok_10m: 212,
  fail_10m: 0,
  ...more,
});
const ceiling = (id: string, more: object) => ({
  id,
  subject_kind: 'group',
  subject_id: 'grp_1',
  window: 'day',
  limit_credits: 40_000_000,
  warn_percent: 80,
  enabled: true,
  version: 1,
  raised_credits: null,
  raised_until: null,
  ...more,
});
const cell = (id: string, settled: number, limit: number) => ({
  ceiling: id,
  window: 'day',
  start: '2026-12-24',
  starts_at: ago(9.7),
  resets_at: ago(-14.3),
  raised_until: null,
  settled,
  held: 200_000,
  limit_credits: limit,
});
const alert = (id: string, about: string, severity: string, count: number, data = {}) => ({
  id,
  key: about,
  product: 'huginn',
  severity,
  state: 'open',
  first_at: ago(1),
  last_at: ago(0.2),
  count,
  data,
  acknowledged_by: null,
});
const none = { min: null, max: null, allowed: null, format: null, max_items: null };
const setting = (id: string, type: string, value: unknown, more: object = {}) => ({
  name: id,
  product: id.split('.')[0],
  type,
  value,
  default: value,
  limits: none,
  write_role: 'admin',
  locked: false,
  is_set: false,
  version: 1,
  updated_by: null,
  updated_at: null,
  ...more,
});
const settings = [
  setting('odin.events.keep_days', 'number', 400),
  setting('odin.brand.name', 'text', 'Northwind'),
  setting('odin.brand.logo_url', 'text', ''),
  setting('odin.brand.color', 'text', ''),
  setting('odin.portal.home', 'text', 'https://northwind.example', { locked: true }),
  setting('heimdall.signin.password.enabled', 'bool', true),
  setting('heimdall.signin.email_code.enabled', 'bool', false),
  setting('heimdall.signin.require_verified_email', 'bool', false),
  setting('heimdall.registration.policy', 'text', 'open'),
  setting('heimdall.token.attribute_names', 'list', ['team']),
];
const resource = (id: string, fields: object, last_test: object | null) => ({
  name: id,
  kind: 'setting',
  fields,
  status: 'ok',
  last_test,
});
const resources = [
  resource(
    'object_store',
    {
      endpoint: 'https://s3.example.org',
      region: 'eu',
      bucket: 'northwind-odin',
      access_key: 'AK',
      secret_key: { is_set: true },
      path_style: true,
      conditional_writes: true,
    },
    { ok: true, at },
  ),
  resource(
    'trace_store',
    { endpoint: 'ch:9440', user: 'odin', password: { is_set: true }, secure: true },
    null,
  ),
  resource(
    'mail',
    {
      host: 'smtp.example.org',
      port: 587,
      user: 'odin',
      password: { is_set: true },
      encryption: 'starttls',
      from_address: 'odin@northwind.example',
      from_name: 'Northwind',
    },
    null,
  ),
];

const trace = (n: number, more: object = {}, call: object = {}) => ({
  trace: `trc_${n}`,
  first_at: ago(n / 60),
  last_at: ago(n / 60),
  root_name: ['support-reply', 'summary', 'code-review'][n % 3],
  root_kind: 'call',
  user: n % 2 ? 'usr_1' : 'usr_9',
  session: 'ses_1',
  spans: 4,
  calls: 1,
  errors: 0,
  ms: 700 + ((n * 811) % 4000),
  input_token: 1200,
  output_token: 310,
  credits: 12_000 + n * 900,
  names: ['support-reply'],
  models: ['large-1'],
  tags: {},
  scores: [],
  call: {
    source: 'huginn',
    code: '',
    rule: '',
    cached: false,
    tries: 1,
    guards: [],
    held_credits: 0,
    stands_for: 0,
    ...call,
  },
  ...more,
});
const traces = [
  trace(1),
  trace(2, { models: ['small-1'], ms: 100, credits: 0 }, { code: 'ceiling_reached' }),
  trace(3, { models: ['small-1'] }),
  trace(4, { ms: 14_200, credits: 184_000 }, { tries: 2 }),
  trace(5),
  trace(6, { models: ['small-1'] }),
  trace(7, { models: [], errors: 1 }),
  trace(8, { models: ['reader-2'] }),
  trace(9),
  trace(10, { models: ['small-1'], ms: 100, credits: 0 }, { code: 'ceiling_reached' }),
  trace(11, { models: ['reader-2'] }),
  trace(12),
];
// Long words, large numbers and one more line.
const long = 'answer-every-question-of-a-customer-about-a-parcel-that-is-late-and-write-the-letter';
const longTraces = [
  trace(1, {
    root_name: long,
    ms: 5_432_100,
    credits: 98_765_432_100,
    models: ['large-1', 'small-1', 'reader-2', 'a-model-with-a-very-long-name-2026-12-24'],
  }),
  trace(2, { root_name: long, user: 'usr_long' }, { code: 'ceiling_reached', stands_for: 123_456 }),
  ...traces.slice(2),
];
const span = (id: string, more: { kind?: string } & object = {}) => ({
  tenant: 't',
  trace: 'trc_1',
  span: id,
  parent: 'root',
  session: 'ses_1',
  kind: 'call',
  name: id,
  source: 'huginn',
  at: ago(1),
  ms: 1900,
  first_ms: 320,
  status: 'ok',
  code: '',
  user: 'usr_1',
  groups: ['grp_1'],
  key: 'key_1',
  client: '',
  caller: '',
  model_name: 'support-reply',
  model: 'large-1',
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
    input_token: 1200,
    cached_input_token: 0,
    cache_write_token: 0,
    output_token: 310,
    reasoning_token: 0,
    image: 0,
    audio_second: 0,
    video_second: 0,
    character: 0,
    request: 0,
  },
  credits: 12_000,
  guard_credits: 0,
  tags: {},
  meta: {},
  level: 'content',
  written_at: ago(1),
  content_until: '2999-01-01T00:00:00Z',
  row_until: '2999-01-01T00:00:00Z',
  input: JSON.stringify({ messages: [{ role: 'user', content: 'Where is my parcel?' }] }),
  output: JSON.stringify({
    choices: [{ message: { role: 'assistant', content: 'It arrives tomorrow before noon.' } }],
  }),
  media: [],
  cut: [],
  // Only a call of a model has tokens.
  ...((more.kind ?? 'call') !== 'call' && { usage: {} }),
  ...more,
});
const tree = {
  trace: trace(1, {
    root_name: 'answer a question',
    ms: 2600,
    credits: 48_000,
    calls: 2,
    errors: 1,
    input_token: 2400,
    output_token: 620,
  }),
  spans: [
    span('root', { parent: '', kind: 'agent', name: 'answer a question', ms: 2600 }),
    span('call', { name: 'support-reply', at: ago(0.9999) }),
    span('tool', { kind: 'tool', name: 'find the parcel', ms: 240, at: ago(0.9998) }),
    span('fail', {
      name: 'summary',
      status: 'error',
      code: 'upstream_error',
      ms: 600,
      at: ago(0.9997),
    }),
  ],
  scores: [],
  content: true,
};
const session = (id: string, user: string) => ({
  session: id,
  user,
  first_at: ago(5),
  last_at: ago(1),
  traces: 2,
  credits: 26_000,
});

const measured = {
  guard_credits: 0,
  saved_credits: 0,
  input_token: 120_000,
  cached_input_token: 0,
  cache_write_token: 0,
  output_token: 31_000,
  reasoning_token: 0,
  image: 0,
  character: 0,
  request: 0,
  audio_second: 0,
  video_second: 0,
};
const pad = (n: number) => String(n).padStart(2, '0');
/** The name of an hour in Amsterdam, which is one hour before UTC in winter. */
const hour = (back: number) =>
  `${new Date(now.getTime() + (1 - back) * H).toISOString().slice(0, 13)}:00`;
export function usage(url: URL, calm = false) {
  const by = (url.searchParams.get('group_by') ?? '').split(',').filter(Boolean);
  const value = (n: number) => 40 + Math.round(70 * (1 + Math.sin(n / 4)));
  const row = (n: number, more: object) => ({
    ...measured,
    calls: value(n),
    credits: value(n) * 37_000,
    input_token: value(n) * 1130,
    output_token: value(n) * 290,
    refused: 0,
    ...more,
  });
  const totals = { ...measured, calls: 2318, credits: 86_400_000, refused: 42 };
  if (by.includes('hour')) {
    const rows = [0, 7 * 24].flatMap((week) =>
      Array.from({ length: 24 }, (_, n) => [
        row(n, { hour: hour(n + week), status: 'ok' }),
        row(n, {
          hour: hour(n + week),
          status: 'refused',
          calls: 0,
          credits: 0,
          refused: n < 5 && !week && !calm ? 8 : 0,
        }),
      ]).flat(),
    );
    return { rows, totals, behind_seconds: 0 };
  }
  const words: Record<string, string[]> = {
    model: ['large-1', 'large-2', 'small-1'],
    name: ['support-reply', 'summary'],
    user: ['usr_1', 'usr_9'],
    key: ['key_1', 'key_2'],
    group: ['grp_1', 'grp_2'],
    provider: ['prv_1', 'prv_2'],
    status: ['ok', 'refused'],
    door: ['openai_chat'],
  };
  let rows: object[] = by.includes('day')
    ? Array.from({ length: 23 }, (_, n) => row(n, { day: `2026-12-${pad(n + 1)}` }))
    : [row(3, {})];
  for (const one of by.filter((each) => each !== 'day')) {
    rows = rows.flatMap((each) =>
      (words[one] ?? ['one']).map((says, at) => ({
        ...each,
        // The first is used most.
        credits: Math.round((each as { credits: number }).credits / (1 + 0.7 * at)),
        calls: Math.round((each as { calls: number }).calls / (1 + 0.4 * at)),
        [one]: says,
      })),
    );
  }
  return { rows, totals, behind_seconds: 0 };
}

const file = (n: number, path: string) => ({
  id: `fil_${n}`,
  path,
  kind: path.endsWith('.md') ? 'note' : path.endsWith('.db') ? 'table' : 'text',
  media_type: 'text/plain',
  version: 3,
  size: 4000,
  sha256: 'x',
  changed_at: at,
  changed_by: 'user',
  deleted_at: null,
  tags: [],
});
const files = ['notes/2026/plan.md', 'customers.db', 'letter.txt', 'todo.md'].map((path, n) =>
  file(n, path),
);
const numbers = {
  files: 4,
  bytes: 4_200_000,
  limit_bytes: 1_073_741_824,
  head: 9,
  changed_at: at,
  template: { id: 'tpl_1', version: 1 },
};
const shared = {
  id: 'spc_1',
  name: 'Handbook',
  description: 'How we work',
  read: 'all_users',
  write: ['grp_1'],
  template_id: null,
  state: 'ready',
  version: 4,
  created_by: 'usr_1',
  created_at: at,
  updated_at: at,
};
const event = (n: number, type: string, kind: string, id: string) => ({
  id: `evt_${n}`,
  at: ago(n),
  type,
  product: type.split('.')[0],
  actor: { kind: 'user', id: 'usr_1' },
  subject: { kind, id },
  data: {},
});
const callRow = (n: number) => ({
  ...measured,
  call: `cal_${n}`,
  at: ago(n / 20),
  user: 'usr_9',
  groups: ['grp_1'],
  key: 'key_1',
  client: '',
  caller: '',
  name: 'support-reply',
  model: 'large-1',
  provider: 'prv_1',
  route: 'rte_1',
  door: 'openai_chat',
  rule: '',
  policy: 'priority',
  tries: 1,
  cached: 0,
  estimated: 0,
  status: n === 2 ? 'refused' : 'ok',
  error_code: n === 2 ? 'ceiling_reached' : '',
  duration_ms: 1900,
  first_byte_ms: 320,
  credits: 12_000,
  stands_for: 0,
  tags: null,
  job: '',
});
const rule = {
  id: 'rul_1',
  position: 10,
  title: 'Support uses the cheapest model',
  when: [{ field: 'name', op: 'eq', value: 'support-reply' }],
  then: { use_policy: 'cheapest' },
  enabled: true,
  version: 1,
};
const guard = {
  id: 'grd_1',
  position: 10,
  title: 'Addresses of customers',
  kind: 'pattern',
  stage: 'output',
  action: 'mask',
  config: { detectors: [{ detector: 'email' }] },
  stream_mode: 'chunk',
  names: ['nam_1'],
  on_error: 'refuse',
  enabled: true,
  version: 1,
};

const client = (id: string, more: object = {}) => ({
  id,
  name: 'Support desk',
  kind: 'confidential',
  redirect_uris: ['https://desk.example.test/back'],
  logout_uris: [],
  allowed_origins: [],
  first_party: false,
  tool: false,
  direct_signin: false,
  scopes: ['openid', 'huginn.call'],
  enabled: true,
  version: 1,
  ...more,
});

export const answers: Record<string, unknown> = {
  '/odin/v1/install': { state: 'installed', version: '1' },
  '/odin/v1/brand': { name: 'Northwind', logo_url: '' },
  '/odin/v1/portal': {},
  '/odin/v1/alerts': only('alerts', [
    alert('alt_1', 'huginn.ceiling.reached.grp_1', 'critical', 41, {
      amount_credits: 40_000_000,
      limit_credits: 40_000_000,
      window: 'day',
    }),
    alert('alt_2', 'huginn.route.unhealthy.rte_1', 'warning', 3, {
      model: 'mdl_1',
      provider: 'prv_1',
    }),
  ]),
  '/odin/v1/settings': { settings },
  '/odin/v1/settings/saga.capture': setting('saga.capture', 'text', 'content'),
  '/odin/v1/settings/muninn.members.access': setting('muninn.members.access', 'text', 'logged'),
  '/odin/v1/resources': { resources },
  '/odin/v1/events': only('events', [
    event(1, 'huginn.catalogue.changed', 'model', 'mdl_1'),
    event(3, 'heimdall.key.created', 'key', 'key_1'),
    event(8, 'heimdall.user.created', 'user', 'usr_9'),
  ]),
  '/odin/v1/webhooks': {
    webhooks: [
      {
        id: 'whk_1',
        url: 'https://hooks.example.test/odin',
        url_shortened: false,
        types: ['heimdall.user.'],
        enabled: true,
        may_reach_inside: false,
        failing_since: null,
        version: 1,
        created_by: 'usr_1',
        created_at: at,
      },
    ],
  },
  '/odin/v1/webhooks/whk_1/deliveries': only('deliveries', []),
  '/heimdall/v1/users': only('users', people),
  ...Object.fromEntries(people.map((one) => [`/heimdall/v1/users/${one.id}`, one])),
  '/heimdall/v1/users/usr_9/sessions': { sessions: [] },
  '/heimdall/v1/users/usr_9/keys': { keys },
  '/heimdall/v1/groups': {
    groups: [
      { id: 'grp_1', name: 'Support', members: 2, created_at: at },
      { id: 'grp_2', name: 'Research', members: 1, created_at: at },
    ],
  },
  '/heimdall/v1/members': only(
    'members',
    people.slice(0, 2).map((user) => ({ user, role: user.role, added_by: 'usr_1', added_at: at })),
  ),
  '/heimdall/v1/members/usr_9/keys': { keys: [{ key: keys[0], acts_for_users: true }] },
  '/heimdall/v1/invites': only('invites', []),
  '/heimdall/v1/keys': only('keys', keys),
  '/heimdall/v1/clients': { clients: [client('cli_1')] },
  '/heimdall/v1/providers': {
    providers: [
      {
        id: 'idp_1',
        kind: 'oidc',
        name: 'Work account',
        issuer: 'https://id.example.test',
        client_id: 'odin',
        scopes: 'openid',
        allowed_domains: [],
        join_verified_email: false,
        enabled: true,
        version: 1,
      },
    ],
  },
  '/huginn/v1/models': {
    object: 'list',
    data: [{ id: 'support-reply', object: 'model', created: 1, owned_by: 'odin' }],
  },
  '/huginn/v1/ceilings': {
    ceilings: [
      ceiling('cei_1', {}),
      ceiling('cei_2', { subject_id: 'grp_2', window: 'week', limit_credits: 150_000_000 }),
      ceiling('cei_3', {
        subject_kind: 'installation',
        subject_id: '',
        window: 'month',
        limit_credits: 4_000_000_000,
      }),
    ],
  },
  '/huginn/v1/ceilings/state': {
    cells: [
      cell('cei_1', 39_800_000, 40_000_000),
      cell('cei_2', 124_000_000, 150_000_000),
      cell('cei_3', 1_400_000_000, 4_000_000_000),
    ],
  },
  '/huginn/v1/ceilings/cei_1/spending': {
    ceiling: ceiling('cei_1', {}),
    starts_at: ago(9.7),
    resets_at: ago(-14.3),
    spending: {
      credits: 39_700_000,
      refused: 41,
      by_user: { top: [{ id: 'usr_9', credits: 31_000_000 }], other_credits: 8_700_000 },
      by_key: { top: [{ id: 'key_1', credits: 39_700_000 }], other_credits: 0 },
      by_name: { top: [{ id: 'support-reply', credits: 39_700_000 }], other_credits: 0 },
    },
  },
  '/huginn/v1/limits': {
    limits: [
      {
        id: 'lim_1',
        subject_kind: 'group',
        subject_id: 'grp_1',
        rpm: 60,
        tpm: 100_000,
        concurrent: 4,
        version: 1,
      },
    ],
  },
  '/huginn/v1/usage/calls': only('rows', [1, 2, 3, 4].map(callRow)),
  '/huginn/v1/admin/names': only('names', [
    name('nam_1', 'support-reply', 'split'),
    name('nam_2', 'summary', 'priority'),
  ]),
  '/huginn/v1/admin/models': only('models', [model('mdl_1', 'large'), model('mdl_2', 'small')]),
  '/huginn/v1/admin/routes': only('routes', [
    route(1, 'prv_1'),
    route(2, 'prv_2'),
    route(3, 'prv_1'),
  ]),
  '/huginn/v1/admin/providers': only('providers', [
    provider('prv_1', 'Noord'),
    provider('prv_2', 'Own cluster'),
  ]),
  '/huginn/v1/admin/drivers': { drivers: [] },
  '/huginn/v1/admin/health': {
    routes: [
      health(1, { state: 'open', open_until: '2999-01-01T00:00:00Z', ok_10m: 7, fail_10m: 3 }),
      health(2, {}),
      health(3, { ttfb_ms: null, total_ms: null, ok_10m: null, fail_10m: null }),
    ],
  },
  '/huginn/v1/admin/prices': only(
    'prices',
    [1, 2, 3].flatMap((n) => [
      price(n, 'input_token', n * 500_000),
      price(n, 'output_token', n * 4_000_000),
    ]),
  ),
  '/huginn/v1/admin/rules': only('rules', [
    rule,
    { ...rule, id: 'rul_2', position: 20, title: 'Research is refused at night', enabled: false },
  ]),
  '/huginn/v1/admin/guards': only('guards', [guard]),
  '/muninn/v1/admin/shared': { spaces: [shared] },
  '/muninn/v1/admin/shared/spc_1': shared,
  '/muninn/v1/spaces/usr_9': { ...numbers, kind: 'user' },
  '/muninn/v1/spaces/spc_1': { ...numbers, kind: 'shared' },
  '/saga/v1/traces': only('traces', traces),
  '/saga/v1/traces/trc_1': tree,
  '/saga/v1/trace-counts': { all: 2318, failed: 3, refused: 42, slow: 12 },
  '/saga/v1/sessions': only('sessions', [session('ses_1', 'usr_1'), session('ses_2', 'usr_9')]),
  '/saga/v1/sessions/ses_1': { session: session('ses_1', 'usr_1'), traces: [traces[0]] },
  '/saga/v1/views': only('views', []),
};

const order = [
  'owner',
  'base_address',
  'key_service',
  'object_store',
  'trace_store',
  'capture',
  'mail',
  'brand',
  'first_provider',
];
/** The installer where the steps before the given one are done. */
const installing = (step?: string) => {
  const before = step === 'done' ? order : order.slice(0, order.indexOf(step ?? 'owner'));
  return {
    '/odin/v1/install': {
      state: step ? 'setup' : 'fresh',
      version: '1',
      steps: Object.fromEntries(
        order.map((id) => [id, { done: before.includes(id), at: null, locked: false }]),
      ),
      required_missing: [],
    },
  };
};

export type Size = readonly [device: string, width: number, height: number];
const twice: Size[] = [['twice', 640, 410]];
const edges: Size[] = [
  ['small', 360, 740],
  ['large', 1600, 900],
];

export interface View {
  no: string;
  name: string;
  path: string;
  /** What is pressed when the page is there. */
  opens?: (page: Page) => Promise<void>;
  /** Answers of its own. */
  with?: Record<string, unknown>;
  role?: string;
  /** Also at the two widths between a phone and a desktop. */
  widths?: boolean;
  /** Nothing was ever called. */
  quiet?: boolean;
  /** What the numbers and the lists do: they never come, or they fail. */
  trouble?: 'loading' | 'failed' | 'part';
  /** What does not answer then, where it is not the usual. */
  fails?: RegExp;
  /** What the trouble is with, where it is not the numbers and the lists. */
  of?: RegExp;
  /** The spaces hold no file. */
  noFiles?: boolean;
  /** Nothing is refused now. */
  quietNow?: boolean;
  /** In place of the usual two. */
  sizes?: Size[];
  /** The window as it is, in the middle of the page. */
  middle?: boolean;
  /** The page is another one than that of the console: no wait for its frame. */
  bare?: boolean;
  /** The one path that is refused, as a store that cannot be reached refuses it. */
  refuses?: string;
}
const press = (button: string | RegExp) => async (page: Page) => {
  await page
    .getByRole('button', { name: button, exact: typeof button === 'string' })
    .first()
    .click();
};
const tab = (says: string) => async (page: Page) => {
  await page.getByRole('tab', { name: says }).first().click();
};
/** The network goes, and then another list is asked for. */
const offline = async (page: Page) => {
  await page.context().setOffline(true);
  await press('Refused only')(page);
  await expect(page.getByText(/^This computer is offline/).first()).toBeVisible();
};
const inDialog = (button: string | RegExp) => async (page: Page) => {
  await press(button)(page);
  await expect(page.locator('[role="dialog"], [role="alertdialog"]').first()).toBeVisible();
};
const back = async (page: Page) => {
  await page.getByRole('button', { name: 'Back' }).click();
  // The pointer goes away: a picture shows a button at rest.
  await page.mouse.move(700, 10);
};

const longTree = {
  ...tree,
  trace: trace(1, {
    root_name: long,
    ms: 5_432_100,
    credits: 98_765_432_100,
    spans: 51,
    calls: 33,
    errors: 1,
    input_token: 39_600,
    output_token: 10_230,
  }),
  spans: [
    span('root', { parent: '', kind: 'agent', name: long, ms: 5_432_100, credits: 98_765_432_100 }),
    ...Array.from({ length: 50 }, (_, n) =>
      span(`s${n}`, {
        name: n % 7 ? `step ${n} of the answer` : `${long}-${n}`,
        kind: n % 3 ? 'call' : 'tool',
        ms: 90_000 + n * 1000,
        at: ago(1 - n / 40),
        ...(n === 9 && { status: 'error', code: 'upstream_error' }),
      }),
    ),
  ],
};
const calm = {
  '/odin/v1/alerts': only('alerts', []),
  '/huginn/v1/ceilings/state': {
    cells: [
      cell('cei_1', 12_800_000, 40_000_000),
      cell('cei_2', 74_000_000, 150_000_000),
      cell('cei_3', 1_400_000_000, 4_000_000_000),
    ],
  },
};
const longNames = {
  '/heimdall/v1/users/usr_1': person(
    'usr_1',
    'Maria Anna Wilhelmina van den Heuvel-Oosterwijk, night shift of the second team',
  ),
};
const refused = { '/saga/v1/traces': only('traces', [traces[1]!, traces[9]!]) };
const nothing = {
  '/odin/v1/alerts': only('alerts', []),
  '/odin/v1/events': only('events', []),
  '/huginn/v1/ceilings': only('ceilings', []),
  '/saga/v1/traces': only('traces', []),
  '/saga/v1/trace-counts': { all: 0, failed: 0, refused: 0, slow: 0 },
};
const tooLong = {
  '/heimdall/v1/users/usr_long': person(
    'usr_long',
    'Maria Anna Wilhelmina van den Heuvel-Oosterwijk, night shift of the second team',
  ),
  '/heimdall/v1/groups': {
    groups: [
      {
        id: 'grp_1',
        name: 'Customer support for parcels that are late, in all countries of the north',
        members: 2,
        created_at: at,
      },
    ],
  },
  '/saga/v1/traces': only('traces', longTraces),
  '/saga/v1/trace-counts': { all: 123_456_789, failed: 3, refused: 42, slow: 12 },
};

const words =
  'Maria Anna Wilhelmina van den Heuvel-Oosterwijk, night shift of the second team of the north';
/** The states of the pages of access, rules and guards: nothing, a failure, and long words. */
const accessStates: View[] = (
  [
    [
      'C23',
      'users',
      '/users',
      /heimdall\/v1\/users(\?|$)/,
      { '/heimdall/v1/users': only('users', []) },
      {
        '/heimdall/v1/users': only('users', [
          person('usr_long', words, {
            email: `${'a.very.long.name.'.repeat(5)}@northwind.example`,
            groups: ['grp_1', 'grp_2'],
          }),
          ...Array.from({ length: 30 }, (_, n) => person(`usr_${n + 20}`, `Person ${n + 1}`)),
        ]),
      },
    ],
    [
      'C25',
      'groups',
      '/groups',
      /heimdall\/v1\/groups/,
      { '/heimdall/v1/groups': { groups: [] } },
      {
        '/heimdall/v1/groups': {
          groups: [
            { id: 'grp_1', name: words, members: 1_234_567, created_at: at },
            { id: 'grp_2', name: long, members: 2, created_at: at },
          ],
        },
      },
    ],
    [
      'C27',
      'members',
      '/members',
      /heimdall\/v1\/members/,
      { '/heimdall/v1/members': only('members', []) },
      {
        '/heimdall/v1/members': only(
          'members',
          [people[0]!, person('usr_long', words, { email: `${long}@northwind.example` })].map(
            (user) => ({ user, role: user.role, added_by: 'usr_1', added_at: at }),
          ),
        ),
      },
    ],
    [
      'C28',
      'keys',
      '/keys',
      /heimdall\/v1\/keys/,
      { '/heimdall/v1/keys': only('keys', []) },
      {
        '/heimdall/v1/keys': only('keys', [
          key('key_1', long, { expires_at: at }),
          key('key_2', words, { revoked_at: at }),
        ]),
      },
    ],
    [
      'C30',
      'applications',
      '/clients',
      /heimdall\/v1\/clients/,
      { '/heimdall/v1/clients': { clients: [] } },
      {
        '/heimdall/v1/clients': {
          clients: [
            client('cli_1', {
              name: words,
              redirect_uris: [`https://desk.example.test/${long}`, 'https://b.example.test/back'],
            }),
            client('cli_2', { name: 'Old desk', kind: 'public', enabled: false }),
          ],
        },
      },
    ],
    [
      'C32',
      'sign-in',
      '/signin',
      /odin\/v1\/settings/,
      { '/heimdall/v1/providers': { providers: [] } },
    ],
    [
      'C39',
      'rules',
      '/rules',
      /admin\/rules/,
      { '/huginn/v1/admin/rules': only('rules', []) },
      {
        '/huginn/v1/admin/rules': only('rules', [
          { ...rule, title: words },
          { ...rule, id: 'rul_2', position: 20, title: long, enabled: false },
        ]),
      },
    ],
    [
      'C41',
      'guards',
      '/guards',
      /admin\/guards/,
      { '/huginn/v1/admin/guards': only('guards', []) },
      {
        '/huginn/v1/admin/guards': only('guards', [
          { ...guard, title: words },
          { ...guard, id: 'grd_2', position: 20, title: long, enabled: false },
        ]),
      },
    ],
  ] satisfies [string, string, string, RegExp, object, object?][]
).flatMap(([no, name, path, fails, none, many]) => [
  { no, name: `${name}-empty`, path, with: none },
  { no, name: `${name}-failed`, path, trouble: 'failed' as const, fails },
  { no, name: `${name}-loading`, path, trouble: 'loading' as const, fails },
  ...(many ? [{ no, name: `${name}-long`, path, with: many, widths: true }] : []),
]);
const tried = {
  version: 7,
  outcome: 'refused',
  error: {
    status: 429,
    code: 'ceiling_reached',
    message: 'no',
    details: { subject_kind: 'user', window: 'day', resets_at: '2026-12-25T00:00:00Z' },
  },
  depends_on: ['cache'],
  steps: ['access', 'read', 'limits', 'rules', 'name', 'guards', 'ceilings'].map((step) => ({
    step,
    result: step === 'ceilings' ? 'refused' : 'passed',
  })),
  estimate: { input_tokens: 1200, output_tokens: 4096, answers: 1 },
  limits: [],
  rules: [{ rule: 'rul_1', matched: true }],
  rule: { id: 'rul_1', then: { use_policy: 'cheapest' } },
  name: { id: 'nam_1', name: 'support-reply' },
  guards: {
    input: [
      {
        guard: 'grd_1',
        action: 'mask',
        result: 'masked',
        found: [{ action: 'mask', detector: 'email' }],
      },
    ],
    output: [],
  },
  question_changed: true,
  cache: 'off',
  candidates: [],
  ceilings: [
    {
      subject_kind: 'user',
      subject_id: 'usr_9',
      window: 'day',
      limit_credits: 5_000_000,
      settled: 4_900_000,
      held: 90_000,
      resets_at: '2026-12-25T00:00:00Z',
      stops: true,
    },
  ],
};
const ofSettings = /\/odin\/v1\/settings$/;
const ofStores = /\/odin\/v1\/resources$/;
const ofHooks = /\/odin\/v1\/webhooks$/;
const ofSpaces = /\/muninn\/v1\/admin\/shared/;
const noHooks = { '/odin/v1/webhooks': { webhooks: [] } };
const noSpaces = { '/muninn/v1/admin/shared': { spaces: [] } };
const access = setting('muninn.members.access', 'text', 'consent');
/** Types a colour of the tokens, so that no colour stands in this file. */
const typeColour = async (page: Page, token: string) => {
  const value = await page.evaluate(
    (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    token,
  );
  await page.getByRole('textbox', { name: 'Colour' }).fill(value);
};
/** The line of a field has too little contrast for a word, so the page changes its shade. */
const typesColour = (page: Page) => typeColour(page, '--color-line-control');
export const views: View[] = [
  ...accessStates,
  ...accessViews(ago),
  {
    no: 'C108',
    name: 'tried-call',
    path: '/try-call',
    with: { '/huginn/v1/admin/calls/try': tried },
    opens: async (page) => {
      const main = page.getByRole('main');
      await main.getByRole('button', { name: /^Name/ }).click();
      await page.getByRole('option', { name: 'support-reply' }).click();
      await main.getByRole('textbox', { name: 'User' }).fill('usr_9');
      await main.getByRole('button', { name: 'Try the call' }).click();
      await expect(main.getByRole('heading', { name: 'Step by step' })).toBeVisible();
    },
  },
  {
    no: 'C106',
    name: 'tried-guard',
    path: '/guards/grd_1',
    with: {
      '/huginn/v1/admin/guards/grd_1/try': {
        fired: true,
        finds: [{ detector: 'email', count: 1 }],
        masked: 'Write to [email] about the parcel.',
      },
    },
    opens: async (page) => {
      await page.getByRole('textbox', { name: 'Text to try' }).fill('Write to a@b.example.');
      await page.getByRole('button', { name: 'Try', exact: true }).click();
      await expect(page.getByText(/^Write to \[email\]/)).toBeVisible();
    },
  },
  {
    no: 'C105',
    name: 'tried-rules',
    path: '/rules',
    with: {
      '/huginn/v1/admin/rules/try': {
        matched: 'rul_1',
        then: { use_policy: 'cheapest' },
        checked: [{ rule: 'rul_1', matched: true }],
      },
    },
    opens: async (page) => {
      const closed = page.getByRole('button', { name: 'Describe a call' });
      if (await closed.isVisible()) await closed.click();
      await page.getByRole('button', { name: 'Try', exact: true }).click();
      await expect(page.getByText('Matched: this rule is applied.')).toBeVisible();
    },
  },
  {
    no: 'C27',
    name: 'invitations',
    path: '/members?tab=invitations',
    with: {
      '/heimdall/v1/invites': only(
        'invites',
        [
          { expires_at: '2027-01-09T09:00:00Z' },
          { expires_at: '2027-01-09T09:00:00Z', used_at: at },
          { expires_at: '2026-01-09T09:00:00Z' },
        ].map((more, n) => ({
          id: `inv_${n}`,
          email: ['lea@northwind.example', 'tom@northwind.example', 'old@northwind.example'][n],
          role: 'developer',
          created_by: 'usr_1',
          created_at: at,
          used_at: null,
          ...more,
        })),
      ),
    },
  },
  { no: 'C24', name: 'user-sessions', path: '/users/usr_9', opens: tab('Sessions') },
  { no: 'C24', name: 'user-keys', path: '/users/usr_9', opens: tab('Keys') },
  {
    no: 'C31',
    name: 'application-form',
    path: '/clients',
    opens: inDialog('Register application'),
  },
  { no: 'C98', name: 'provider-form', path: '/signin', opens: inDialog('Add provider') },
  { no: 'C25', name: 'group-form', path: '/groups', opens: inDialog('Add group') },
  { no: 'C20', name: 'overview', path: '/', widths: true },
  {
    no: 'C20',
    name: 'overview-well',
    path: '/',
    with: calm,
    quietNow: true,
  },
  { no: 'C20', name: 'overview-part-failed', path: '/', trouble: 'part' },
  { no: 'C20', name: 'overview-scrolled', path: '/', sizes: [['phone', 390, 800]], middle: true },
  { no: 'C20', name: 'overview-edges', path: '/', sizes: edges },
  // A window of 1280 at 200 percent has the room of 640.
  { no: 'C20', name: 'overview-at-200-percent', path: '/', sizes: twice },
  { no: 'C51', name: 'traces-offline', path: '/traces', opens: offline },
  { no: 'C17', name: 'not-allowed', path: '/spaces/usr_9', role: 'reader' },
  {
    no: 'C20',
    name: 'overview-search',
    path: '/',
    sizes: [['desktop', 1280, 820]],
    opens: inDialog(/Search or go to/),
  },
  { no: 'C20', name: 'overview-empty', path: '/', quiet: true, with: nothing },
  { no: 'C20', name: 'overview-loading', path: '/', trouble: 'loading' },
  { no: 'C20', name: 'overview-failed', path: '/', trouble: 'failed' },
  { no: 'C20', name: 'overview-long', path: '/', with: tooLong, widths: true },
  { no: 'C21', name: 'first-call', path: '/start', widths: true },
  {
    no: 'C93',
    name: 'first-hour',
    path: '/',
    quiet: true,
    with: { '/odin/v1/alerts': only('alerts', []) },
  },
  { no: 'C22', name: 'alerts', path: '/alerts' },
  { no: 'C23', name: 'users', path: '/users', widths: true },
  { no: 'C24', name: 'user', path: '/users/usr_9', widths: true },
  { no: 'C25', name: 'groups', path: '/groups' },
  { no: 'C26', name: 'group', path: '/groups/grp_1', widths: true },
  { no: 'C27', name: 'members', path: '/members', widths: true },
  { no: 'C28', name: 'keys', path: '/keys', widths: true },
  { no: 'C29', name: 'key', path: '/keys/key_1' },
  { no: 'C30', name: 'applications', path: '/clients' },
  { no: 'C31', name: 'application', path: '/clients/cli_1', widths: true },
  { no: 'C32', name: 'sign-in-of-users', path: '/signin', widths: true },
  { no: 'C33', name: 'providers', path: '/providers' },
  { no: 'C34', name: 'provider', path: '/providers/prv_1' },
  { no: 'C35', name: 'models', path: '/models', widths: true },
  {
    no: 'C35',
    name: 'models-empty',
    path: '/models',
    with: { '/huginn/v1/admin/models': only('models', []) },
  },
  { no: 'C35', name: 'models-loading', path: '/models', trouble: 'loading' },
  { no: 'C35', name: 'models-failed', path: '/models', trouble: 'failed' },
  {
    no: 'C35',
    name: 'models-long',
    path: '/models',
    widths: true,
    with: {
      '/huginn/v1/admin/models': only('models', [
        model('mdl_1', long),
        ...Array.from({ length: 30 }, (_, n) => model(`mdl_${n + 2}`, `model-${n + 2}`)),
      ]),
    },
  },
  { no: 'C36', name: 'model', path: '/models/mdl_1' },
  { no: 'C37', name: 'names', path: '/names' },
  { no: 'C38', name: 'name', path: '/names/nam_1' },
  { no: 'C39', name: 'rules', path: '/rules', widths: true },
  { no: 'C40', name: 'rule-new', path: '/rules/new' },
  { no: 'C40', name: 'rule', path: '/rules/rul_1', widths: true },
  { no: 'C41', name: 'guards', path: '/guards', widths: true },
  { no: 'C42', name: 'guard', path: '/guards/grd_1', widths: true },
  { no: 'C43', name: 'guard-new', path: '/guards/new' },
  { no: 'C43', name: 'guard-edit', path: '/guards/grd_1/edit' },
  { no: 'C44', name: 'try-a-call', path: '/try-call', widths: true },
  { no: 'C45', name: 'ceilings', path: '/ceilings' },
  { no: 'C46', name: 'ceiling-new', path: '/ceilings/new' },
  { no: 'C47', name: 'ceiling', path: '/ceilings/cei_1' },
  { no: 'C48', name: 'usage', path: '/usage?group_by=day,model', widths: true },
  { no: 'C48', name: 'usage-empty', path: '/usage', quiet: true },
  { no: 'C48', name: 'usage-loading', path: '/usage', trouble: 'loading' },
  { no: 'C48', name: 'usage-failed', path: '/usage', trouble: 'failed' },
  {
    no: 'C48',
    name: 'usage-long',
    path: '/usage?group_by=day,model,user',
    with: longNames,
    widths: true,
  },
  { no: 'C48', name: 'usage-days', path: '/usage', opens: press(/^Days/) },
  { no: 'C48', name: 'usage-who', path: '/usage?user=usr_1', opens: press(/^Who/) },
  { no: 'C48', name: 'usage-groups', path: '/usage', opens: press(/^By/) },
  { no: 'C49', name: 'health', path: '/health' },
  { no: 'C50', name: 'live', path: '/live', widths: true },
  { no: 'C51', name: 'traces', path: '/traces', widths: true },
  { no: 'C51', name: 'traces-refused', path: '/traces?status=refused', with: refused },
  { no: 'C51', name: 'traces-none', path: '/traces?name=nobody', with: nothing },
  {
    no: 'C51',
    name: 'traces-scrolled',
    path: '/traces',
    sizes: [['phone', 390, 800]],
    middle: true,
  },
  { no: 'C51', name: 'traces-edges', path: '/traces', sizes: edges },
  { no: 'C51', name: 'traces-filters', path: '/traces', opens: press('Filters') },
  { no: 'C51', name: 'traces-columns', path: '/traces', opens: press('Columns') },
  { no: 'C51', name: 'traces-empty', path: '/traces', with: nothing },
  { no: 'C51', name: 'traces-loading', path: '/traces', trouble: 'loading' },
  { no: 'C51', name: 'traces-failed', path: '/traces', trouble: 'failed' },
  { no: 'C51', name: 'traces-long', path: '/traces', with: tooLong, widths: true },
  {
    no: 'C112',
    name: 'filters',
    path: '/traces?user=usr_1&status=refused',
    opens: async (page) => {
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    },
  },
  {
    no: 'C112',
    name: 'days',
    path: '/traces',
    opens: (page) => page.locator('[data-range]').click(),
  },
  { no: 'C52', name: 'trace', path: '/traces/trc_1', widths: true },
  { no: 'C52', name: 'trace-loading', path: '/traces/trc_1', trouble: 'loading' },
  { no: 'C52', name: 'trace-failed', path: '/traces/trc_1', trouble: 'failed' },
  {
    no: 'C52',
    name: 'trace-long',
    path: '/traces/trc_1',
    with: { '/saga/v1/traces/trc_1': longTree },
    widths: true,
  },
  {
    no: 'C52',
    name: 'trace-chosen',
    path: '/traces/trc_1',
    opens: async (page) => page.getByRole('treeitem').nth(1).click(),
  },
  {
    no: 'C52',
    name: 'trace-all-steps',
    path: '/traces/trc_1',
    with: { '/saga/v1/traces/trc_1': longTree },
    opens: async (page) => {
      await page.getByRole('button', { name: 'Show all' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'Show all' }).click();
    },
  },
  ...(['Route', 'Numbers', 'Scores', 'Raw'] as const).map((says) => ({
    no: 'C52',
    name: `trace-${says.toLowerCase()}`,
    path: '/traces/trc_1',
    sizes: [['desktop', 1280, 820]] as Size[],
    opens: tab(says),
  })),
  {
    no: 'C52',
    name: 'trace-json',
    path: '/traces/trc_1',
    opens: async (page) => page.getByRole('switch', { name: 'Show as JSON' }).first().click(),
  },
  { no: 'C53', name: 'sessions', path: '/sessions', widths: true },
  { no: 'C54', name: 'session', path: '/sessions/ses_1', widths: true },
  { no: 'C55', name: 'space', path: '/spaces/usr_9' },
  { no: 'C56', name: 'shared-spaces', path: '/shared' },
  { no: 'C57', name: 'shared-space', path: '/shared/spc_1', widths: true },
  { no: 'C58', name: 'settings', path: '/settings', widths: true },
  { no: 'C58', name: 'settings-odin', path: '/settings/odin' },
  { no: 'C59', name: 'stores', path: '/resources', widths: true },
  { no: 'C60', name: 'events', path: '/events', widths: true },
  { no: 'C61', name: 'webhooks', path: '/webhooks', widths: true },
  { no: 'C62', name: 'webhook', path: '/webhooks/whk_1' },
  { no: 'C63', name: 'mail', path: '/mail' },
  { no: 'C64', name: 'brand', path: '/brand' },
  { no: 'C65', name: 'portal', path: '/portal' },

  { no: 'C03', name: 'not-a-member', path: '/', role: '', bare: true },
  { no: 'C04', name: 'no-permission', path: '/settings', role: 'nobody' },
  { no: 'C05', name: 'not-found', path: '/no/such/page' },
  { no: 'C07', name: 'missing', path: '/names/nam_404' },
  {
    no: 'C09',
    name: 'failed-read',
    path: '/names',
    with: { '/huginn/v1/admin/names': undefined },
  },
  {
    no: 'C10',
    name: 'empty',
    path: '/names',
    with: { '/huginn/v1/admin/names': only('names', []) },
  },
  { no: 'C11', name: 'not-built', path: '/capture' },
  { no: 'C70', name: 'rate-limits', path: '/ceilings?tab=limits' },
  { no: 'C77', name: 'usage-calls', path: '/usage?tab=calls' },
  { no: 'C86', name: 'step-route', path: '/traces/trc_1', opens: tab('Route') },
  { no: 'C89', name: 'step-raw', path: '/traces/trc_1', opens: tab('Raw') },
  {
    no: 'C132',
    name: 'take-access-away',
    path: '/users/usr_9',
    opens: inDialog(/Take access away/),
  },
  { no: 'C133', name: 'make-a-key', path: '/keys', opens: inDialog('Make a key') },
  { no: 'C135', name: 'revoke-a-key', path: '/keys', opens: inDialog(/^Revoke/) },
  { no: 'C138', name: 'invite', path: '/members', opens: inDialog('Invite') },
  { no: 'C139', name: 'transfer', path: '/members', opens: inDialog(/Transfer ownership/) },
  { no: 'C141', name: 'new-secret', path: '/clients/cli_1', opens: inDialog('New secret') },
  { no: 'C144', name: 'make-an-account', path: '/users', opens: inDialog('Make an account') },
  { no: 'C146', name: 'delete-a-group', path: '/groups/grp_1', opens: inDialog('Delete group') },
  {
    no: 'C150',
    name: 'delete-a-webhook',
    path: '/webhooks/whk_1',
    opens: inDialog('Delete the address'),
  },
  { no: 'C153', name: 'provider-form', path: '/providers', opens: inDialog('Add provider') },
  { no: 'C154', name: 'model-form', path: '/models', opens: inDialog('Add model') },
  { no: 'C156', name: 'name-form', path: '/names', opens: inDialog('Add name') },
  { no: 'C168', name: 'shared-form', path: '/shared', opens: inDialog(/Make a shared space/) },
  {
    no: 'C180',
    name: 'command-menu',
    path: '/keys',
    opens: async (page) => {
      await page.keyboard.press('ControlOrMeta+k');
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  {
    no: 'C181',
    name: 'member-menu',
    path: '/keys',
    opens: async (page) => {
      const all = page.getByRole('button', { name: 'All', exact: true });
      if (await all.isVisible()) await all.click();
      await page
        .getByRole('button', { name: /Ada Bakker/ })
        .first()
        .click();
      await expect(page.getByRole('menu')).toBeVisible();
    },
  },
  {
    no: 'C185',
    name: 'select-open',
    path: '/alerts',
    opens: async (page) => {
      await page.getByRole('main').getByRole('combobox').first().click();
      await expect(page.getByRole('listbox')).toBeVisible();
    },
  },
  {
    no: 'C191',
    name: 'critical-alert',
    path: '/keys',
    with: {
      '/odin/v1/alerts': only('alerts', [alert('alt_9', 'huginn.meter.rebuilding', 'critical', 1)]),
    },
  },

  { no: 'I01', name: 'installer-owner', path: '/', with: installing(), bare: true },
  ...['base_address', 'key_service', 'object_store', 'trace_store', 'capture', 'brand', 'done'].map(
    (step, n) => ({
      no: ['I07', 'I08', 'I09', 'I10', 'I11', 'I13', 'I15'][n]!,
      name: `installer-${step.replace('_', '-')}`,
      path: '/',
      with: installing(step),
      bare: true,
    }),
  ),
  {
    no: 'I12',
    name: 'installer-mail',
    path: '/',
    with: installing('brand'),
    bare: true,
    opens: async (page) => {
      await back(page);
      await page.getByRole('textbox', { name: 'Host' }).waitFor();
    },
  },
  {
    no: 'I14',
    name: 'installer-first-provider',
    path: '/',
    with: installing('done'),
    bare: true,
    opens: back,
  },
  // The settings and the data: their states.
  { no: 'C58', name: 'settings-loading', path: '/settings', trouble: 'loading', of: ofSettings },
  { no: 'C58', name: 'settings-failed', path: '/settings', trouble: 'failed', of: ofSettings },
  { no: 'C58', name: 'settings-none', path: '/settings/huginn' },
  {
    no: 'C58',
    name: 'settings-typed',
    path: '/settings/odin',
    opens: async (page) => {
      await page.getByRole('spinbutton').fill('5');
      await typeColour(page, '--color-link');
    },
  },
  {
    no: 'C58',
    name: 'settings-long',
    path: '/settings/odin',
    with: {
      '/odin/v1/settings': {
        settings: [
          setting('odin.brand.name', 'text', long, { default: long.repeat(2), version: 3 }),
          setting('odin.alerts.mail_roles', 'list', [long, 'owner', 'admin']),
          setting(`odin.${long.replaceAll('-', '_')}`, 'text', 'x', { locked: true }),
        ],
      },
    },
  },
  { no: 'C59', name: 'stores-failed', path: '/resources', trouble: 'failed', of: ofStores },
  {
    no: 'C59',
    name: 'stores-failing',
    path: '/resources',
    with: {
      '/odin/v1/resources': {
        resources: [
          { ...resources[0]!, status: 'failing', last_test: { ok: false, at, cause: 'timeout' } },
          { ...resources[2]!, status: 'unset' },
          {
            name: 'key_service',
            kind: 'environment',
            fields: { address: 'https://keys.example.org', role: 'odin' },
            status: 'ok',
            last_test: null,
          },
        ],
      },
    },
  },
  { no: 'C60', name: 'events-empty', path: '/events', with: nothing },
  { no: 'C60', name: 'events-failed', path: '/events', trouble: 'failed' },
  { no: 'C60', name: 'events-loading', path: '/events', trouble: 'loading' },
  {
    no: 'C147',
    name: 'one-event',
    path: '/events',
    opens: async (page) => {
      await page.getByText('huginn.catalogue.changed').click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  { no: 'C61', name: 'webhooks-empty', path: '/webhooks', with: noHooks },
  { no: 'C61', name: 'webhooks-failed', path: '/webhooks', trouble: 'failed', of: ofHooks },
  {
    no: 'C62',
    name: 'webhook-deliveries',
    path: '/webhooks/whk_1',
    with: {
      '/odin/v1/webhooks/whk_1/deliveries': {
        deliveries: [
          { id: 'dlv_3', at: ago(1), status: 200, duration_ms: 84, tries: 1 },
          { id: 'dlv_2', at: ago(2), status: 500, duration_ms: 1204, tries: 3 },
          { id: 'dlv_1', at: ago(30), status: 0, duration_ms: 10_000, tries: 8 },
        ],
      },
    },
  },
  { no: 'C64', name: 'brand-typed', path: '/brand', opens: typesColour },
  { no: 'C22', name: 'alerts-empty', path: '/alerts?state=closed', with: nothing },
  { no: 'C22', name: 'alerts-failed', path: '/alerts', trouble: 'failed' },
  { no: 'C56', name: 'shared-empty', path: '/shared', with: noSpaces },
  { no: 'C56', name: 'shared-failed', path: '/shared', trouble: 'failed', of: ofSpaces },
  { no: 'C56', name: 'shared-loading', path: '/shared', trouble: 'loading', of: ofSpaces },
  {
    no: 'C118',
    name: 'files-no-match',
    path: '/shared/spc_1',
    with: {},
    noFiles: true,
    opens: async (page) => {
      await page.getByRole('textbox', { name: 'The path begins with' }).fill('letters/');
      await press('Show')(page);
      await expect(page.getByText('No file matches')).toBeVisible();
    },
  },
  {
    no: 'C119',
    name: 'one-file',
    path: '/shared/spc_1',
    opens: async (page) => {
      await page.getByRole('button', { name: 'Open todo.md' }).click();
      await expect(page.getByRole('region', { name: /^(The|One)? ?file/i }).last()).toBeVisible();
    },
  },
  {
    no: 'C119',
    name: 'one-table-file',
    path: '/shared/spc_1',
    opens: async (page) => {
      await page.getByRole('button', { name: 'Open customers.db' }).click();
      await expect(page.getByRole('button', { name: /^Download/ })).toBeVisible();
    },
  },
  { no: 'C120', name: 'new-note', path: '/shared/spc_1', opens: press('New note') },
  { no: 'C118', name: 'files-of-a-user', path: '/spaces/usr_9', opens: press('Open the files') },
  {
    no: 'C117',
    name: 'space-consent',
    path: '/spaces/usr_9',
    with: { '/odin/v1/settings/muninn.members.access': access },
  },
  // The answers and the troubles of a step.
  {
    no: 'I09',
    name: 'installer-files-passed',
    widths: true,
    path: '/',
    with: { ...installing('object_store'), '/odin/v1/resources/object_store/test': { ok: true } },
    bare: true,
    opens: async (page) => {
      await press('Test')(page);
      await expect(page.getByText('It works')).toBeVisible();
    },
  },
  {
    no: 'I09',
    name: 'installer-files-failed',
    path: '/',
    with: installing('object_store'),
    refuses: '/odin/v1/resources/object_store/test',
    bare: true,
    opens: async (page) => {
      await press('Test')(page);
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    no: 'I09',
    name: 'installer-files-long',
    path: '/',
    with: {
      ...installing('object_store'),
      '/odin/v1/resources': {
        resources: [
          resource(
            'object_store',
            {
              endpoint: `https://${long.replaceAll(' ', '-')}.example.org`,
              region: 'eu',
              bucket: long,
              access_key: 'AK',
              secret_key: { is_set: true },
              path_style: true,
            },
            { ok: false, at, cause: 'wrong_credentials' },
          ),
        ],
      },
    },
    bare: true,
  },
  {
    no: 'I09',
    name: 'installer-files-not-read',
    path: '/',
    with: installing('object_store'),
    refuses: '/odin/v1/resources',
    bare: true,
  },
  {
    no: 'I02',
    name: 'installer-owner-refused',
    path: '/',
    with: installing(),
    bare: true,
    opens: press('Create the owner'),
  },
  {
    no: 'I05',
    name: 'installer-not-the-owner',
    path: '/',
    with: installing('mail'),
    role: 'admin',
    bare: true,
  },
  ...pagesB({ installing }),
  ...viewsD2,
  ...viewsD3,
];

export const sizes = [
  ['desktop', 1280, 820],
  ['phone', 390, 800],
] as const;
/** The rail, and the side panel that is closed. */
export const between = [
  ['tablet', 768, 1024],
  ['narrow', 1024, 820],
] as const;

/** Signs the page in and gives it the answers of the view. Returns what had no answer. */
export async function prepare(page: Page, origin: string, view: View) {
  await page.clock.setFixedTime(now);
  const unanswered = await signIn(page, origin, view.role ?? 'owner', {
    ...answers,
    ...view.with,
  });
  if (view.refuses) {
    await page.route(
      (url) => url.pathname === view.refuses,
      (one) =>
        one.fulfill({
          status: 503,
          json: {
            error: {
              code: 'store_unavailable',
              message: 'The store does not answer.',
              request_id: 'rqs_01JFW3',
              details: { cause: 'no_address' },
            },
          },
        }),
    );
  }
  await page.route('**/huginn/v1/usage?*', (one) =>
    one.fulfill({
      json: view.quiet
        ? { rows: [], totals: { calls: 0, credits: 0 }, behind_seconds: 0 }
        : usage(new URL(one.request().url()), view.quietNow),
    }),
  );
  if (view.trouble) {
    await page.route(
      view.fails ??
        view.of ??
        (view.trouble === 'part'
          ? /\/huginn\/v1\/usage/
          : /\/(saga\/v1\/|huginn\/v1\/(usage|ceilings|admin\/models)|odin\/v1\/(events|alerts))/),
      (one) =>
        view.trouble !== 'loading'
          ? one.fulfill({
              status: 503,
              json: {
                error: {
                  code: 'store_unavailable',
                  message: 'The store does not answer.',
                  request_id: 'rqs_01JFW3',
                },
              },
            })
          : undefined,
    );
  }
  await page.route('**/saga/v1/live*', (one) =>
    one.fulfill({
      contentType: 'text/event-stream',
      body: tree.spans.map((each) => `event: span\ndata: ${JSON.stringify(each)}\n\n`).join(''),
    }),
  );
  await page.route(/\/muninn\/v1\/spaces\/[^/]+\//, (one) => {
    const [, , , , , what] = new URL(one.request().url()).pathname.split('/');
    return one.fulfill({
      json:
        what === 'refs'
          ? { refs: [], unread: [] }
          : { files: view.noFiles ? [] : files, next_after: null },
    });
  });
  return unanswered;
}

/** Draws the view in a window of this size and theme, and does what is pressed there. */
export async function openView(
  page: Page,
  origin: string,
  view: View,
  theme: 'light' | 'dark',
  size: Size,
) {
  const [, width, height] = size;
  await page.context().setOffline(false);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto(`${origin}/console${view.path}`);
  // What is shown to one who is no member has a heading too, and every page has one.
  // A dialog that the address opens hides the page behind it from the tree of roles.
  const heading = page.getByRole('heading', { level: 1, includeHidden: true }).first();
  await expect(heading).toBeVisible({ timeout: 120_000 });
  const settled = async () => {
    // The live list and the answers that are asked again never let the network rest.
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
  };
  if (view.trouble) {
    // The shape of what comes, or what could not be shown.
    const sign = view.trouble === 'loading' ? 'main [data-skeleton]' : 'main [role="alert"]';
    await expect(page.locator(sign).first()).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
  } else {
    await settled();
  }
  if (view.no !== 'C50' && !view.trouble) await page.waitForLoadState('networkidle');
  if (view.opens) {
    await view.opens(page);
    // A window that opens is placed a moment later.
    await page.waitForTimeout(400);
    await settled();
  }
  // One main button in a view at most; an open dialog is a view of its own.
  const mains = await page.evaluate(() => {
    const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
    const seen = dialogs[dialogs.length - 1] ?? document;
    return seen.querySelectorAll('.bg-primary').length;
  });
  const single = [
    /^C(2[01]|2[3-9]|3[0-2]|35|39|4[0-4]|48|5[0-4]|98|99|10[568]|13[2-9]|14[1-6])$/,
    /^(C(20|21|22|35|48|5\d|6[0-5]|11[789]|120)|I\d\d)$/,
  ];
  if (single.some((one) => one.test(view.no))) expect(mains).toBeLessThanOrEqual(1);
  if (view.middle)
    await page.evaluate(() =>
      scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2),
    );
  // The bar at the bottom of a phone would lie over the middle of a long page: the window grows instead.
  if (width < 760 && !view.middle) {
    const long = await page.evaluate(() => document.documentElement.scrollHeight);
    if (long > height) await page.setViewportSize({ width, height: long });
  }
}
