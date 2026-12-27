// @vitest-environment jsdom
// The effect of a change is shown before it is saved: the bar "Not saved", the review, undo, a change
// by somebody else, and the question before a page is left.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { dismissToast } from '@iraven/odin-ui';

import type { Ceiling, Guard, Name, Rule } from '../../api/hooks/huginn';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
let writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
server.events.on('request:start', ({ request }) => {
  const path = new URL(request.url).pathname;
  if (request.method === 'GET' || !path.startsWith('/huginn/')) return;
  const entry = { method: request.method, path, body: {} };
  writes.push(entry);
  void request
    .clone()
    .json()
    .then((body) => (entry.body = body as Record<string, unknown>));
});

let rule: Rule;
let guard: Guard;
let name: Name;
let ceiling: Ceiling;

const list = (path: string, key: string, rows: () => unknown[]) =>
  http.get(at(path), () => json({ [key]: rows(), next_cursor: null }));
/** A change as the service makes it: refused when the version is not the stored one. */
const patch = <T extends { version: number }>(
  path: string,
  stored: () => T,
  put: (next: T) => void,
) =>
  http.patch(at(path), async ({ request }) => {
    const body = (await request.json()) as Partial<T>;
    if (body.version !== stored().version) return failure(409, 'version_conflict');
    const next = { ...stored(), ...body, version: stored().version + 1 };
    put(next);
    return json(next);
  });

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  writes = [];
  rule = {
    id: 'rul_1',
    title: 'Tools',
    position: 10,
    when: [{ field: 'name', op: 'eq', value: 'chat' }],
    then: { use_policy: 'cheapest' },
    enabled: true,
    version: 4,
  };
  guard = {
    id: 'grd_1',
    title: 'Addresses',
    position: 10,
    kind: 'pattern',
    stage: 'input',
    action: 'flag',
    config: { detectors: [{ detector: 'email' }] } as unknown as Guard['config'],
    stream_mode: 'hold',
    names: [],
    on_error: 'refuse',
    enabled: true,
    version: 2,
  };
  name = {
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
    models: [
      { model: 'mdl_1', priority: 1, weight: 0 },
      { model: 'mdl_2', priority: 2, weight: 0 },
    ],
  };
  ceiling = {
    id: 'cei_1',
    subject_kind: 'installation',
    subject_id: '',
    window: 'month',
    limit_credits: 40_000_000,
    warn_percent: 80,
    raised_credits: null,
    raised_until: null,
    enabled: true,
    version: 4,
  };
  server.use(
    ...around(),
    list('/huginn/v1/admin/rules', 'rules', () => [rule]),
    list('/huginn/v1/admin/guards', 'guards', () => [guard]),
    list('/huginn/v1/admin/names', 'names', () => [name]),
    list('/huginn/v1/admin/models', 'models', () =>
      ['mdl_1', 'mdl_2'].map((id, i) => ({
        id,
        slug: ['alpha', 'beta'][i],
        doors: ['openai_chat'],
        policy: 'priority',
        enabled: true,
        version: 1,
      })),
    ),
    list('/huginn/v1/admin/routes', 'routes', () =>
      ['mdl_1', 'mdl_2'].map((model_id, i) => ({
        id: `rte_${i + 1}`,
        model_id,
        provider_id: 'prv_1',
        upstream_model: ['alpha', 'beta'][i],
        priority: 1,
        weight: 100,
        enabled: true,
        version: 1,
      })),
    ),
    list('/huginn/v1/admin/providers', 'providers', () => [
      { id: 'prv_1', name: 'OpenAI', enabled: true },
    ]),
    list('/huginn/v1/admin/prices', 'prices', () =>
      ['alpha', 'beta'].flatMap((upstream_model) =>
        ['input_token', 'output_token'].map((unit) => ({
          provider_id: 'prv_1',
          upstream_model,
          unit,
          tier_from: 0,
          credits: 1,
          per: 1,
          valid_from: '2020-01-01T00:00:00.000Z',
        })),
      ),
    ),
    http.get(at('/huginn/v1/admin/health'), () => json({ routes: [] })),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [] })),
    http.get(at('/huginn/v1/ceilings'), () => json({ ceilings: [ceiling] })),
    http.get(at('/huginn/v1/ceilings/state'), () =>
      json({
        cells: [
          {
            ceiling: 'cei_1',
            window: 'month',
            start: '2026-12-01',
            starts_at: '2026-12-01T00:00:00Z',
            resets_at: '2027-01-01T00:00:00Z',
            raised_until: null,
            settled: 30_000_000,
            held: 0,
            limit_credits: ceiling.limit_credits,
          },
        ],
      }),
    ),
    http.get(at('/huginn/v1/usage'), ({ request }) => {
      const by = new URL(request.url).searchParams.get('group_by');
      if (by === 'name,key') return failure(503, 'store_unavailable');
      const rows =
        by === 'name,user'
          ? [
              { name: 'chat', user: 'usr_1', calls: 1000, credits: 1 },
              { name: 'chat', user: 'usr_2', calls: 204, credits: 1 },
            ]
          : [{ name: 'chat', calls: 1204, credits: 39_700_000 }];
      return json({ rows, totals: {}, behind_seconds: 0 });
    }),
    http.get(at('/odin/v1/events'), () =>
      json({
        events: [
          {
            id: 'evt_1',
            at: '2026-12-23T10:42:00Z',
            type: 'huginn.catalogue.changed',
            actor: { kind: 'user', id: 'usr_2' },
            data: {},
          },
        ],
        next_cursor: null,
      }),
    ),
    http.get(at('/heimdall/v1/users/usr_1'), () =>
      json({ id: 'usr_1', display_name: 'Ada', email: 'ada@example.com' }),
    ),
    http.get(at('/heimdall/v1/users/usr_2'), () =>
      json({ id: 'usr_2', display_name: 'Ines Duarte', email: 'ines@example.test' }),
    ),
    patch(
      '/huginn/v1/admin/rules/rul_1',
      () => rule,
      (next) => (rule = next),
    ),
    patch(
      '/huginn/v1/admin/guards/grd_1',
      () => guard,
      (next) => (guard = next),
    ),
    patch(
      '/huginn/v1/admin/names/nam_1',
      () => name,
      (next) => (name = next),
    ),
    patch(
      '/huginn/v1/ceilings/cei_1',
      () => ceiling,
      (next) => (ceiling = next),
    ),
    http.post(at('/huginn/v1/admin/guards'), async ({ request }) => {
      guard = { ...guard, ...((await request.json()) as Guard), id: 'grd_1', version: 1 };
      return json(guard, 201);
    }),
  );
});
afterEach(() => {
  act(() => void dismissToast());
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const open = (path: string, role = 'admin') => show(log, path, role);
const button = (text: string | RegExp) => screen.getByRole('button', { name: text });
const found = (text: string | RegExp) => screen.findByRole('button', { name: text });
const bar = () => screen.queryByRole('region', { name: 'Not saved' });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const address = () => window.location.pathname.replace('/console', '');
const titleBox = () => screen.getByLabelText<HTMLInputElement>('Title');

/** Opens the rule, gives it a new title and asks for the review. */
async function retitle(user: Awaited<ReturnType<typeof open>>['user'], title = 'Tools first') {
  await screen.findByDisplayValue('Tools');
  type('Title', title);
  await user.click(button('Review and save'));
  return screen.findByRole('dialog', { name: 'Review the change' });
}

describe('a rule', () => {
  test('nothing is said until it changed; discard brings back what is stored', async () => {
    const { user } = await open('/rules/rul_1');
    await screen.findByDisplayValue('Tools');
    expect(bar()).toBeNull();
    type('Title', 'Other');
    expect(bar()!.textContent).toContain('Calls still use the old state.');
    await accessible();
    await user.click(button('Discard'));
    expect(titleBox().value).toBe('Tools');
    expect(bar()).toBeNull();
    expect(writes).toHaveLength(0);
  });

  test('the review says before and after; undo writes the earlier value', async () => {
    const { user } = await open('/rules/rul_1');
    const dialog = await retitle(user);
    expect(dialog.textContent).toContain('Before: Tools');
    expect(dialog.textContent).toContain('After: Tools first');
    await accessible();
    await user.click(within(dialog).getByRole('button', { name: 'Save the rule' }));
    await user.click(await found('Undo'));
    await waitFor(() => expect(writes).toHaveLength(2));
    await waitFor(() => expect(rule.title).toBe('Tools'));
    expect(writes[0]!.body).toMatchObject({ version: 4, title: 'Tools first' });
    expect(writes[1]!.body).toMatchObject({ version: 5, title: 'Tools' });
    await screen.findByText('Undone');
    await waitFor(() => expect(titleBox().value).toBe('Tools'));
  });

  test('undo writes nothing over a later change, and says so', async () => {
    const { user } = await open('/rules/rul_1');
    const dialog = await retitle(user);
    await user.click(within(dialog).getByRole('button', { name: 'Save the rule' }));
    const undo = await found('Undo');
    rule = { ...rule, title: 'Theirs', version: 9 };
    await user.click(undo);
    await screen.findByText('Not undone: somebody changed it since.');
    expect(rule.title).toBe('Theirs');
  });

  test('a change by somebody else is said with who and when, and both are shown', async () => {
    const { user } = await open('/rules/rul_1');
    await screen.findByDisplayValue('Tools');
    type('Title', 'Mine');
    rule = { ...rule, title: 'Theirs', version: 5 };
    await user.click(button('Review and save'));
    const dialog = await screen.findByRole('dialog', { name: 'Review the change' });
    await waitFor(() => expect(dialog.textContent).toContain('Ines Duarte saved this'));
    expect(dialog.textContent).toContain('Saved now: Theirs');
    expect(dialog.textContent).toContain('Yours: Mine');
    expect(writes).toHaveLength(0);
    expect(titleBox().value).toBe('Mine');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the rule and replace theirs' }),
    );
    await waitFor(() => expect(rule.title).toBe('Mine'));
    expect(writes[0]!.body).toMatchObject({ version: 5 });
  });

  test('a conflict that the service finds overwrites nothing', async () => {
    const { user } = await open('/rules/rul_1');
    const dialog = await retitle(user, 'Mine');
    rule = { ...rule, title: 'Theirs', version: 5 };
    await user.click(within(dialog).getByRole('button', { name: 'Save the rule' }));
    await waitFor(() => expect(bar()!.textContent).toContain('saved this'));
    expect(bar()!.textContent).toContain('Theirs');
    expect(rule.title).toBe('Theirs');
  });
});

describe('leaving a page with a change that is not saved', () => {
  const ask = () => screen.findByRole('dialog', { name: 'Leave without saving?' });
  const link = () =>
    within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
      name: /^Overview/,
    });

  test('a link asks once; stay keeps the change, leave drops it', async () => {
    const { user } = await open('/rules/rul_1');
    await screen.findByDisplayValue('Tools');
    type('Title', 'Mine');
    await user.click(link());
    await user.click(within(await ask()).getByRole('button', { name: 'Stay here' }));
    expect(address()).toBe('/rules/rul_1');
    expect(titleBox().value).toBe('Mine');
    await user.click(link());
    await user.click(
      within(await ask()).getByRole('button', { name: 'Leave and drop the change' }),
    );
    await waitFor(() => expect(address()).not.toBe('/rules/rul_1'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('the back button asks too', async () => {
    const { user } = await open('/rules');
    await user.click(await found('More for Tools'));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await screen.findByDisplayValue('Tools');
    type('Title', 'Mine');
    act(() => window.history.back());
    await user.click(within(await ask()).getByRole('button', { name: 'Stay here' }));
    await waitFor(() => expect(address()).toBe('/rules/rul_1'));
  });

  test('closing the tab asks, and only with a change', async () => {
    await open('/rules/rul_1');
    await screen.findByDisplayValue('Tools');
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    type('Title', 'Mine');
    expect(leave()).toBe(true);
  });
});

describe('a guard', () => {
  test('a new one only watches, and says what that means; adding it has no undo', async () => {
    const { user } = await open('/guards');
    await user.click(await found('Add guard'));
    await screen.findByLabelText('Title');
    expect(address()).toBe('/guards/new');
    const trail = screen.getByRole('navigation', { name: 'Trail' });
    within(trail).getByRole('link', { name: 'Guards' });
    expect(screen.getByRole('combobox', { name: 'Action' }).textContent).toContain('Only watch');
    screen.getByText(/records when it fires and changes nothing/i);
    type('Title', 'Mail');
    await user.click(screen.getByRole('checkbox', { name: 'Email address' }));
    await user.click(button('Review and save'));
    await user.click(await found('Start watching'));
    await waitFor(() => expect(address()).toBe('/guards/grd_1'));
    expect(writes[0]!.body).toMatchObject({ action: 'flag' });
    await screen.findByText('Saved');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  test('one that only watches offers mask or refuse, and names no number', async () => {
    const { user } = await open('/guards/grd_1');
    const offer = await screen.findByRole('region', { name: 'It only watches' });
    expect(offer.textContent).not.toMatch(/\d/);
    await user.click(within(offer).getByRole('button', { name: 'Mask what it finds' }));
    await screen.findByRole('region', { name: 'Not saved' });
    expect(address()).toBe('/guards/grd_1/edit');
    await user.click(button('Review and save'));
    await user.click(await found('Start masking'));
    await waitFor(() => expect(guard.action).toBe('mask'));
  });
});

describe('a ceiling', () => {
  test('the button names the result, and undo puts the earlier limit back', async () => {
    const { user } = await open('/ceilings');
    await user.click(await found(/^Edit Installation/));
    await screen.findByLabelText('Limit');
    expect(address()).toBe('/ceilings/cei_1');
    screen.getByRole('heading', { level: 1, name: 'Installation, each month' });
    type('Limit', '60');
    await user.click(button('Review and save'));
    await user.click(await found('Raise to $60.00'));
    await user.click(await found('Undo'));
    await waitFor(() => expect(ceiling.limit_credits).toBe(40_000_000));
    expect(writes[0]!.body).toEqual({
      version: 4,
      limit_credits: 60_000_000,
      warn_percent: 80,
      enabled: true,
    });
    expect(writes[1]!.body).toMatchObject({ version: 5, limit_credits: 40_000_000 });
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>('Limit').value).toBe('40.00'),
    );
  });
});

describe('a name', () => {
  test('the effect has today from the meter; a part that fails fails alone', async () => {
    await open('/names/nam_1');
    const effect = await screen.findByRole('complementary', { name: 'What would happen' });
    await waitFor(() => expect(effect.textContent).toContain('1,204'));
    expect(effect.textContent).toContain('$39.70');
    expect(effect.textContent).toMatch(/People\s*2/);
    await waitFor(() => expect(effect.textContent).toMatch(/Keys\s*Not known/));
    expect(effect.textContent).toContain('An estimate');
  });

  test('a new order is shown before and after, and saved with the version', async () => {
    const { user } = await open('/names/nam_1');
    const effect = () => screen.getByRole('complementary', { name: 'What would happen' });
    await waitFor(() => expect(effect().textContent).toContain('alpha is tried first'));
    await user.click(await found('Move beta up'));
    expect(bar()).not.toBeNull();
    await waitFor(() => expect(effect().textContent).toContain('beta is tried first'));
    // A model that has its own name upstream is not named twice.
    expect(effect().textContent).toContain('alpha, OpenAI, $');
    await user.click(button('Review and save'));
    const dialog = await screen.findByRole('dialog', { name: 'Review the change' });
    expect(dialog.textContent).toContain('Before: alpha, beta');
    expect(dialog.textContent).toContain('After: beta, alpha');
    await user.click(within(dialog).getByRole('button', { name: 'Put beta first' }));
    await waitFor(() => expect(name.version).toBe(4));
    expect(writes[0]!.body).toMatchObject({ version: 3 });
    await found('Undo');
  });
});

test('a reader is not given an editor', async () => {
  server.use(http.get(at('/huginn/v1/ceilings'), () => HttpResponse.json({ ceilings: [] })));
  await open('/rules/new', 'reader');
  await screen.findByRole('heading', { level: 1, name: 'You may not open this page' });
});
