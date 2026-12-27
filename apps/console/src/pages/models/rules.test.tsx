// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { Guard, Name, Rule } from '../../api/hooks/huginn';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
let sent: { method: string; path: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const entry = { method: request.method, path: new URL(request.url).pathname, body: '' };
  if (entry.path.startsWith('/huginn/')) sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const writes = () => sent.filter((one) => one.method !== 'GET');
const body = (index = 0): unknown => JSON.parse(writes()[index]!.body);

const rule = (id: string, title: string, position: number, more: Partial<Rule> = {}): Rule => ({
  id,
  title,
  position,
  when: [{ field: 'has_tools', op: 'eq', value: true }],
  then: { use_name: 'chat' },
  enabled: true,
  version: 4,
  ...more,
});
const first = rule('rul_1', 'Tools', 10);
const second = rule('rul_2', 'Staff', 20, {
  when: [{ field: 'user.role', op: 'eq', value: 'admin' }],
  then: { refuse: 'no_admins' },
});
const newer = rule('rul_3', 'Newer', 30, {
  when: [{ field: 'region', op: 'eq', value: 'eu' }],
});
const named: Name = {
  id: 'nam_1',
  name: 'chat',
  policy: 'priority',
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 3600,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 3,
  models: [],
};
const guard = (id: string, title: string, more: Partial<Guard> = {}): Guard => ({
  id,
  title,
  position: 10,
  kind: 'pattern',
  stage: 'output',
  action: 'mask',
  config: { detectors: [{ detector: 'email' }] } as unknown as Guard['config'],
  stream_mode: 'chunk',
  names: [],
  on_error: 'refuse',
  enabled: true,
  version: 2,
  ...more,
});
const pattern = guard('grd_1', 'Addresses');
const judge = guard('grd_2', 'Judge', {
  position: 20,
  kind: 'model',
  stage: 'input',
  action: 'refuse',
  stream_mode: 'hold',
  config: { name: 'chat', instruction: 'Judge it.', send: 'all_messages' } as never,
});

const list = (name: string, rows: unknown[]) =>
  http.get(at(`/huginn/v1/admin/${name}`), () => json({ [name]: rows, next_cursor: null }));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  server.use(
    ...around(),
    list('rules', [first, second, newer]),
    list('names', [named]),
    list('guards', [pattern, judge]),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [] })),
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
const admin = '/huginn/v1/admin';

describe.each([
  ['/rules', 'rules', 'Tools', /No rule yet/],
  ['/guards', 'guards', 'Addresses', /No guard yet/],
])('the page %s', (path, kind, row, empty) => {
  test('loading, then its rows', async () => {
    const view = await open(path);
    await screen.findByText(row);
    await accessible();
    view.unmount();
  });

  test('empty', async () => {
    server.use(list(kind, []));
    await open(path);
    await screen.findByText(empty);
  });

  test('an error shows its code and request id', async () => {
    server.use(http.get(at(`${admin}/${kind}`), () => failure(500, 'internal_error')));
    await open(path);
    await screen.findByText('internal_error', {}, { timeout: 10_000 });
    screen.getByText('rqs_9');
  });

  test('a reader sees the list and no control that writes', async () => {
    await open(path, 'reader');
    await screen.findByText(row);
    expect(
      screen.queryByRole('button', { name: /^(Add rule|Add guard|Edit|Delete|Move|More)/ }),
    ).toBeNull();
    expect(screen.queryByRole('switch', { name: /switched on/ })).toBeNull();
  });
});

describe('rules', () => {
  test('the order is sent whole', async () => {
    server.use(http.post(at(`${admin}/rules/order`), () => json({ rules: [], next_cursor: null })));
    await open('/rules');
    await screen.findByText('Tools');
    fireEvent.click(button('Move Staff up'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({ ids: ['rul_2', 'rul_1', 'rul_3'] });
  });

  test('switching off sends the version', async () => {
    server.use(http.patch(at(`${admin}/rules/rul_1`), () => json(first)));
    await open('/rules');
    await screen.findByText('Tools');
    fireEvent.click(screen.getByRole('switch', { name: 'Tools switched on' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({ enabled: false, version: 4 });
  });

  test('a rule of a newer version is shown as it is and never written', async () => {
    const { user } = await open('/rules');
    await screen.findByText(/cannot read this rule/);
    screen.getByText(/"region"/);
    expect(screen.queryByRole('link', { name: 'Newer' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Newer switched on' })).toBeNull();
    await user.click(button('More for Newer'));
    await screen.findByRole('menuitem', { name: 'Delete' });
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
  });

  test('a new rule is sent as section 8 has it', async () => {
    server.use(http.post(at(`${admin}/rules`), () => json(first, 201)));
    const { user } = await open('/rules');
    await screen.findByText('Tools');
    await user.click(button('Add rule'));
    const form = within(await screen.findByRole('form', { name: 'Rules' }));
    await user.type(form.getByLabelText('Title'), 'No');
    await user.click(form.getByRole('radio', { name: 'Refuse the call' }));
    await user.type(form.getByRole('textbox', { name: 'Reason code' }), 'closed');
    await user.click(button('Review and save'));
    await user.click(await screen.findByRole('button', { name: 'Add the rule' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({ title: 'No', when: [], then: { refuse: 'closed' }, enabled: true });
  });

  test.each(['/rules/new', '/rules/rul_1', '/guards/new', '/guards/grd_1/edit'])(
    'the save action of %s is there before the first change',
    async (path) => {
      const { user } = await open(path);
      await screen.findByRole('switch', { name: 'Switched on' });
      expect(button('Review and save')).toHaveProperty('disabled', true);
      await user.click(screen.getByRole('switch', { name: 'Switched on' }));
      // The bar "Not saved" has taken its place: one main button, not two.
      expect(button('Review and save')).toHaveProperty('disabled', false);
      expect(document.querySelectorAll('main .bg-primary')).toHaveLength(1);
    },
  );

  test('an unfinished rule is not sent', async () => {
    const { user } = await open('/rules');
    await screen.findByText('Tools');
    await user.click(button('Add rule'));
    // Something is changed, so that the bar is there; the title is still missing.
    await user.click(await screen.findByRole('switch', { name: 'Switched on' }));
    await user.click(button('Review and save'));
    screen.getByText('Give the rule a title.');
    screen.getByText('Choose a name or a policy, or refuse the call.');
    expect(writes()).toHaveLength(0);
  });

  test('a change by somebody else is said, and what was typed stays', async () => {
    server.use(http.patch(at(`${admin}/rules/rul_1`), () => failure(409, 'version_conflict')));
    const { user } = await open('/rules');
    await screen.findByText('Tools');
    await user.click(button('More for Tools'));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const title = await screen.findByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'My words');
    await user.click(button('Review and save'));
    await user.click(await screen.findByRole('button', { name: 'Save the rule' }));
    await screen.findByText(/saved this/);
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('My words');
    expect(body()).toMatchObject({ version: 4, title: 'My words' });
  });

  test('try marks the rule that matched and the condition that failed', async () => {
    server.use(
      http.post(at(`${admin}/rules/try`), () =>
        json({
          matched: 'rul_2',
          then: { refuse: 'no_admins' },
          checked: [
            { rule: 'rul_1', matched: false, failed_condition: 0 },
            { rule: 'rul_2', matched: true },
          ],
        }),
      ),
    );
    const { user } = await open('/rules');
    await screen.findByText('Tools');
    const tryIt = within(screen.getByRole('region', { name: 'Try a call' }));
    await user.type(tryIt.getByLabelText('Name asked'), 'chat');
    await user.click(tryIt.getByRole('button', { name: 'Try' }));
    await screen.findByText('Matched: this rule is applied.');
    screen.getByText('Did not match. Condition 1 does not hold: Has tools is true');
    screen.getByText('Not looked at.');
    expect(body()).toMatchObject({ name: 'chat', door: 'openai_chat', caller: 'user' });
  });

  test("a try with a user's own key sends the fields of the user", async () => {
    server.use(
      http.post(at(`${admin}/rules/try`), () => json({ matched: null, then: null, checked: [] })),
    );
    const { user } = await open('/rules');
    await screen.findByText('Tools');
    const tryIt = within(screen.getByRole('region', { name: 'Try a call' }));
    await user.click(tryIt.getByRole('combobox', { name: 'Kind of caller' }));
    await user.click(screen.getByRole('option', { name: "A user's own key" }));
    await user.click(tryIt.getByRole('combobox', { name: 'Role of the user' }));
    await user.click(screen.getByRole('option', { name: 'Admin' }));
    await user.click(tryIt.getByRole('button', { name: 'Try' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(writes()[0]!.body).not.toBe(''));
    expect(body()).toMatchObject({ caller: 'user_key', user: { role: 'admin' } });
  });

  const OWN = /also holds when the user calls with a key of their own/;
  const ROLE = 'The role of the user counts for their own key too.';
  const SLUG = /also holds for a call by the slug of a model/;
  const SLUG_NOT = /judged under the slug too/;
  test.each([
    ['the role', [{ field: 'user.role', op: 'eq', value: 'admin' }], [OWN, ROLE]],
    ['a group', [{ field: 'user.groups', op: 'in', value: ['grp_1'] }], [OWN]],
    [
      'an attribute, but one kind of caller',
      [
        { field: 'user.attr.team', op: 'eq', value: 'a' },
        { field: 'caller', op: 'eq', value: 'user' },
      ],
      [],
    ],
    ['the name asked', [{ field: 'name', op: 'eq', value: 'chat' }], [SLUG]],
    ['any other name', [{ field: 'name', op: 'ne', value: 'chat' }], [SLUG_NOT]],
  ])(
    'a rule on %s says before saving whom it holds for',
    async (_, when, said: (string | RegExp)[]) => {
      server.use(list('rules', [rule('rul_1', 'Held', 10, { when: when as Rule['when'] })]));
      await open('/rules/rul_1');
      await screen.findByRole('form', { name: /./ });
      for (const words of [OWN, ROLE, SLUG, SLUG_NOT])
        expect(screen.queryByText(words) !== null).toBe(said.includes(words));
    },
  );
});

describe('guards', () => {
  test('a new pattern guard, with each detector that takes something', async () => {
    server.use(http.post(at(`${admin}/guards`), () => json(pattern, 201)));
    const { user } = await open('/guards');
    await screen.findByText('Addresses');
    await user.click(button('Add guard'));
    const form = within(await screen.findByRole('form', { name: 'Guards' }));
    // A new guard only watches; this one is to mask.
    await user.click(form.getByRole('combobox', { name: 'Action' }));
    await user.click(screen.getByRole('option', { name: 'Mask what is found' }));
    await user.type(form.getByLabelText('Title'), 'Secrets');
    for (const name of [
      'Email address',
      'Phone number',
      'Payment card number',
      'IBAN',
      'IP address',
      'Words or phrases',
      'Patterns (RE2)',
      'Longer than a number of characters',
    ])
      await user.click(form.getByRole('checkbox', { name }));
    form.getByText('A call that cannot be masked is refused.');
    await user.type(form.getByRole('textbox', { name: 'Words or phrases' }), 'top secret');
    fireEvent.change(form.getByRole('textbox', { name: 'Patterns' }), {
      target: { value: 'a{2,5}\nb+' },
    });
    fireEvent.change(form.getByRole('spinbutton', { name: 'Most characters' }), {
      target: { value: '4000' },
    });
    await user.click(button('Review and save'));
    await user.click(await screen.findByRole('button', { name: 'Start masking' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({
      title: 'Secrets',
      kind: 'pattern',
      stage: 'input',
      action: 'mask',
      stream_mode: 'hold',
      on_error: 'refuse',
      enabled: true,
      names: [],
      config: {
        detectors: [
          { detector: 'email' },
          { detector: 'phone' },
          { detector: 'card' },
          { detector: 'iban' },
          { detector: 'ip_address' },
          { detector: 'words', words: ['top secret'] },
          { detector: 'regex', patterns: ['a{2,5}', 'b+'] },
          { detector: 'max_chars', max: 4000 },
        ],
      },
    });
  });

  test('a guard that checks piece by piece says what that misses', async () => {
    await open('/guards/grd_1');
    await screen.findByText(/longer than 64 characters can be missed/);
    screen.getByText('A call that cannot be masked is refused.');
  });

  test('the order is sent whole', async () => {
    server.use(
      http.post(at(`${admin}/guards/order`), () => json({ guards: [], next_cursor: null })),
    );
    await open('/guards');
    await screen.findByText('Addresses');
    fireEvent.click(button('Move Judge up'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({ ids: ['grd_2', 'grd_1'] });
  });

  test('try shows the counts and the masked text, and keeps the text nowhere', async () => {
    const text = 'mail ada@example.com today';
    server.use(
      http.post(at(`${admin}/guards/grd_1/try`), () =>
        json({
          fired: true,
          finds: [{ detector: 'email', count: 1 }],
          masked: 'mail [email] today',
        }),
      ),
    );
    const { user, client } = await open('/guards/grd_1');
    await user.type(await screen.findByLabelText('Text to try'), text);
    await user.click(button('Try'));
    await screen.findByText('mail [email] today');
    screen.getByText('Email address: 1');
    expect(body()).toEqual({ text });
    const kept = JSON.stringify([
      { ...localStorage },
      { ...sessionStorage },
      window.location.href,
      client
        .getQueryCache()
        .getAll()
        .map((q) => [q.queryKey, q.state.data]),
      client
        .getMutationCache()
        .getAll()
        .map((m) => m.state),
    ]);
    expect(kept).not.toContain('ada@example.com');
  });

  test('a model guard can be read and edited, and the gateway is asked for no try by itself', async () => {
    server.use(http.patch(at(`${admin}/guards/grd_2`), () => failure(409, 'version_conflict')));
    const { user } = await open('/guards/grd_2');
    await screen.findByRole('button', { name: 'Try' });
    await user.click(button('Edit'));
    // Something is changed, so that there is something to save.
    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(button('Review and save'));
    await user.click(await screen.findByRole('button', { name: 'Save the guard' }));
    await screen.findByText(/saved this/);
    expect(body()).toMatchObject({
      version: 2,
      config: { name: 'chat', instruction: 'Judge it.', send: 'all_messages' },
    });
  });

  test('a model guard is tried: the cost is said before the press, and then what it cost', async () => {
    server.use(
      http.post(at(`${admin}/guards/grd_2/try`), () =>
        json({ allow: false, reason: 'rude', credits: 7000 }),
      ),
    );
    const { user } = await open('/guards/grd_2');
    const text = await screen.findByLabelText('Text to try');
    screen.getByText(/calls the model and costs credits/);
    expect(writes()).toHaveLength(0);
    await user.type(text, 'a text');
    await user.click(button('Try'));
    await screen.findByText('The guard fires on this text.');
    screen.getByText('Reason: rude');
    screen.getByText('The try cost $0.0070.');
    expect(body()).toEqual({ text: 'a text' });
  });

  test('a model guard that lets a text pass says so', async () => {
    server.use(
      http.post(at(`${admin}/guards/grd_2/try`), () =>
        json({ allow: true, reason: '', credits: 7000 }),
      ),
    );
    const { user } = await open('/guards/grd_2');
    await user.type(await screen.findByLabelText('Text to try'), 'a text');
    await user.click(button('Try'));
    await screen.findByText('The guard lets this text pass.');
    expect(screen.queryByText(/^Reason:/)).toBeNull();
  });

  test('a member who may not write guards is offered no try of a model guard', async () => {
    await open('/guards/grd_2', 'developer');
    await screen.findByText('Judge');
    expect(screen.queryByRole('button', { name: 'Try' })).toBeNull();
  });

  const watching = (on_error: string) => list('guards', [{ ...judge, action: 'flag', on_error }]);
  const FULL = 'If a ceiling is full, the guarded call is refused, whatever you choose here.';
  test.each(['refuse', 'allow'])(
    'a model guard that only watches does not say that no call is refused (%s)',
    async (on_error) => {
      server.use(watching(on_error));
      await open('/guards/grd_2/edit');
      await screen.findByText(FULL);
      screen.getByText('Each find is recorded. A full ceiling still refuses the call.');
      expect(screen.queryByText(/no call is refused|Calls go on as before/)).toBeNull();
      const fails = 'If the call to the judging name fails, the guarded call is still refused.';
      expect(screen.queryByText(fails) !== null).toBe(on_error === 'refuse');
    },
  );

  test('the page of a watching model guard says that a full ceiling refuses', async () => {
    server.use(watching('allow'));
    await open('/guards/grd_2');
    await screen.findByText(/A full ceiling still refuses the call\./);
    expect(screen.queryByText(/changes nothing/)).toBeNull();
  });

  test('a guard that only watches holds no answer back', async () => {
    server.use(
      list('guards', [guard('grd_1', 'Addresses', { action: 'flag', stream_mode: 'hold' })]),
    );
    await open('/guards/grd_1/edit');
    await screen.findByText('This guard only watches, so it holds nothing back.');
    expect(screen.queryByText(/after it was checked/)).toBeNull();
  });

  test('a guard of a newer version is shown and never written', async () => {
    server.use(list('guards', [guard('grd_9', 'Later', { config: { classifier: 'x' } as never })]));
    await open('/guards/grd_9');
    await screen.findByText(/cannot read this guard/);
    screen.getByText(/a guard that masks or refuses, it refuses the call/);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try' })).toBeNull();
    button('Delete Later');
  });

  test('a developer may not write guards', async () => {
    await open('/guards/grd_1', 'developer');
    await screen.findByLabelText('Text to try');
    expect(screen.queryByRole('button', { name: /^(Edit|Delete)/ })).toBeNull();
  });
});

describe('the list of alerts', () => {
  const alert = (id: string, key: string) => ({
    id,
    key,
    product: 'huginn',
    severity: 'warning',
    state: 'open',
    first_at: '2026-12-01T10:00:00Z',
    last_at: '2026-12-01T11:00:00Z',
    count: 3,
    data: {},
    acknowledged_by: null,
  });
  const answer = () =>
    json({
      alerts: [
        alert('alt_1', 'huginn.ceiling.reached'),
        alert('alt_2', 'huginn.route.unhealthy.rte_01abc'),
        alert('alt_3', 'huginn.rule.of.a.member'),
      ],
      next_cursor: null,
    });

  test('the words of the key, else of the key without its id, and the id', async () => {
    server.use(http.get(at('/odin/v1/alerts'), answer));
    await open('/alerts', 'reader');
    await screen.findByText('A spending ceiling is reached. Calls under it are refused.');
    screen.getByText('A route to a model is failing.');
    screen.getByText('rte_01abc');
    screen.getByText('huginn.rule.of.a.member');
    expect(screen.queryByRole('button', { name: /Acknowledge/ })).toBeNull();
    await accessible();
  });

  test('acknowledge', async () => {
    const asked: string[] = [];
    server.use(
      http.get(at('/odin/v1/alerts'), answer),
      http.post(at('/odin/v1/alerts/alt_2/acknowledge'), ({ request }) => {
        asked.push(request.url);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open('/alerts');
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Acknowledge: A route to a model is failing.',
      }),
    );
    await waitFor(() => expect(asked).toHaveLength(1));
  });

  test('empty', async () => {
    await open('/alerts');
    await screen.findByText('No alert here');
  });

  test('an error shows its code', async () => {
    server.use(http.get(at('/odin/v1/alerts'), () => failure(500, 'internal_error')));
    await open('/alerts');
    await screen.findAllByText('internal_error', {}, { timeout: 10_000 });
  });
});
