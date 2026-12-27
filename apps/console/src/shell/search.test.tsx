// @vitest-environment jsdom
// The command menu finds pages, actions, people and objects, and only those of the role.
import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { can } from '../permissions';
import { at, heimdall } from '../test/fake';
import { around, failure, json, show } from '../test/render';
import { actions } from './actions';
import { idTarget, isSecret } from './nav';
import { hits } from './things';

const { server, log } = heimdall();
const mixed = 'x7Kp2Vq9Lm4Rt8Wz1Nc6Bd3Fg5Hj0Ys-Qa_Ue';
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

let asked: string[];
let people: (q: string) => Response | Promise<Response>;

const person = (id: string, display_name: string, email: string) => ({ id, display_name, email });

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  asked = [];
  people = () => json({ users: [], next_cursor: null });
  const list = (path: string, body: object) => http.get(at(path), () => json(body));
  server.use(
    list('/huginn/v1/admin/names', { names: [{ id: 'nam_1', name: 'support-reply' }] }),
    list('/huginn/v1/admin/models', { models: [{ id: 'mdl_1', slug: 'support-model' }] }),
    list('/huginn/v1/admin/providers', { providers: [{ id: 'prv_1', name: 'Support <b>x</b>' }] }),
    list('/huginn/v1/admin/guards', { guards: [{ id: 'grd_1', title: 'No cards' }] }),
    list('/huginn/v1/admin/rules', { rules: [{ id: 'rul_1', title: 'Night shift' }] }),
    list('/heimdall/v1/groups', { groups: [{ id: 'grp_1', name: 'Support' }] }),
    list('/heimdall/v1/clients', { clients: [{ id: 'cli_1', name: 'Help desk' }] }),
    list('/heimdall/v1/members', { members: [], next_cursor: null }),
    http.get(at('/heimdall/v1/keys'), () =>
      json({
        keys: [
          { id: 'key_1', name: 'ticket-importer', revoked_at: null },
          { id: 'key_2', name: 'ticket-old', revoked_at: '2026-12-01T00:00:00Z' },
        ],
        next_cursor: null,
      }),
    ),
    http.get(at('/heimdall/v1/users'), ({ request }) =>
      people(new URL(request.url).searchParams.get('q') ?? ''),
    ),
    ...around(),
  );
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    asked.push(url.pathname + url.search);
  });
});
afterEach(() => {
  server.resetHandlers();
  server.events.removeAllListeners();
});

const options = () => screen.queryAllByRole('option').map((one) => one.textContent);
const usersAsked = () => asked.filter((one) => one.startsWith('/heimdall/v1/users?'));

async function open(role = 'admin') {
  const view = await show(log, '/capture', role);
  await view.user.keyboard('{Control>}k{/Control}');
  await screen.findByRole('combobox');
  return view;
}

describe('objects', () => {
  test('are found by name, each with its kind, as text, and opened by keyboard', async () => {
    const { user } = await open('reader');
    await user.keyboard('support');
    await waitFor(() =>
      expect(options()).toEqual([
        'support-replyName',
        'support-modelModel',
        'Support <b>x</b>Provider',
        'SupportGroup',
      ]),
    );
    expect(screen.getByText('Objects (4)')).toBeTruthy();
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(window.location.pathname).toBe('/console/models/mdl_1'));
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  test('are read only when somebody types, and once, not at each key', async () => {
    const { user } = await open();
    expect(asked.filter((one) => /admin|groups|clients|keys|users\?/.test(one))).toEqual([]);
    await user.keyboard('ticket');
    await waitFor(() => expect(options()).toEqual(['ticket-importerKey']));
    expect(asked.filter((one) => one.startsWith('/huginn/v1/admin/names'))).toHaveLength(1);
  });

  test('a rule stands there only for who may open it', async () => {
    const { user } = await open('reader');
    await user.keyboard('n');
    await waitFor(() => expect(options()).toContain('No cardsGuard'));
    expect(options()).not.toContain('Night shiftRule');
  });

  test('that cannot be read are said, and the others stand', async () => {
    server.use(http.get(at('/huginn/v1/admin/names'), () => failure(500, 'internal')));
    const { user } = await open();
    await user.keyboard('support-r');
    expect(await screen.findByText(/Nothing found\. Some lists could not be read/)).toBeTruthy();
    await user.keyboard('{Backspace}m');
    await waitFor(() => expect(options()).toEqual(['support-modelModel']));
  });

  test('nothing found says so, once everything was read', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    people = async () => {
      await held;
      return json({ users: [], next_cursor: null });
    };
    const { user } = await open();
    await user.keyboard('Aufbewahrungsfrist');
    await waitFor(() => expect(usersAsked()).toHaveLength(1));
    expect(screen.getByText('Loading')).toBeTruthy();
    release();
    expect(await screen.findByText('Nothing found')).toBeTruthy();
  });

  test('more than twenty are cut, and the number of all is said', () => {
    const many = Array.from({ length: 30 }, (_, n) => ({
      id: `nam_${n}`,
      kind: 'name' as const,
      label: `reply-${n}`,
      to: '/names/x',
    }));
    const found = hits(many, 'REPLY');
    expect(found.shown).toHaveLength(20);
    expect(found.count).toBe(30);
    expect(hits(many, ' ').count).toBe(0);
  });
});

describe('people', () => {
  test('are asked for once the typing rests, five at most', async () => {
    people = () =>
      json({ users: [person('usr_9', 'Ines Duarte', 'ines@a.test')], next_cursor: null });
    const { user } = await open('reader');
    await user.keyboard('ines');
    await waitFor(() => expect(options()).toEqual(['Ines Duarteines@a.test']));
    expect(usersAsked()).toEqual(['/heimdall/v1/users?q=ines&limit=5']);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(window.location.pathname).toBe('/console/users/usr_9'));
  });

  test('an answer to an earlier question is not shown', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    people = async (q) => {
      if (q === 'in') await held;
      return json({ users: [person(`usr_${q}`, `Found ${q}`, 'x@a.test')], next_cursor: null });
    };
    const { user, client } = await open();
    await user.keyboard('in');
    await waitFor(() => expect(usersAsked()).toHaveLength(1));
    await user.keyboard('es');
    await waitFor(() => expect(options()).toContain('Found inesx@a.test'));
    release();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(options()).not.toContain('Found inx@a.test');
    // What was asked is not kept once the menu is closed.
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        JSON.stringify(
          client
            .getQueryCache()
            .getAll()
            .map((q) => q.queryKey),
        ),
      ).not.toContain('ines'),
    );
  });

  test.each([
    'odk_01kd5m5c8jj1_abc',
    'sk-proj-abcdefgh',
    'whsec_abcdefgh',
    'Bearer abcdefgh',
    'eyJhbGciOiJFUzI1NiJ9.e30.x',
    'cal_01kd5m7rqwz7',
    // OpenAI, Anthropic, Gemini in both forms, MiniMax; hosts that speak OpenAI's form.
    `sk-proj-${mixed}`,
    `sk-ant-api03-${mixed}`,
    `AIzaSy${mixed}`,
    `AQ.Ab8${mixed}`,
    `sk-api-${mixed}`,
    '0123456789abcdef0123456789abcdef',
    `gsk_${mixed}`,
    // A refresh token of Heimdall has no mark of its own.
    mixed,
    `odk_01kd5m5c8jj1abcdefghjkmnpq_${mixed}`,
    'Tr0ub4dor&3',
    'hunter2',
    'kjHgTfRdEsWaQzXcVbNm',
    '........',
    'q'.repeat(31),
    'ก'.repeat(101),
    'correct-horse-battery-staple',
    'https://ada:secret@a.test',
    'ada:secret@a.test',
  ])('%s is not sent', async (text) => {
    const { user, client } = await open();
    await user.click(screen.getByRole('combobox'));
    await user.paste(text);
    await user.keyboard('{End}');
    // Said only when the time for a question has passed and every question was answered.
    await screen.findByText(/^Nothing found/, undefined, { timeout: 5000 });
    expect(client.isFetching()).toBe(0);
    expect(usersAsked()).toEqual([]);
    expect(options().filter((one) => one?.startsWith('Open'))).toEqual([]);
  });

  test.each([
    'Zoë',
    "O'Brien",
    'D’Angelo',
    'Müller-Lüdenscheidt',
    'Leutheusser-Schnarrenberger',
    'Dr. J. van der Berg, jr.',
    'McDonald',
    'Eyjólfur',
    'Aizawa',
    '山田 太郎',
    'Иван Петров',
    'علی\u200cرضا',
    'अनिल कुमार',
    // One word: Thai, Khmer, Burmese and Japanese stand without spaces; long ones of Latin and Tamil.
    'พระบาทสมเด็จพระปรมินทรมหาภูมิพลอดุลยเดช',
    'ព្រះបាទនរោត្តមសីហនុវរ្ម័នរាជហរិវង្ស',
    'အောင်ဆန်းစုကြည်မောင်မောင်ခင်မြင့်',
    'クリストファー・アレクサンダー・ジョンソン',
    'Venkatanarasimharajuvaripeta',
    'திருநாவுக்கரசுசுப்பிரமணியன்',
    'ines.duarte+7@a-b.test',
  ])('%s is a name or an address, and is asked for', async (text) => {
    const { user } = await open();
    await user.click(screen.getByRole('combobox'));
    await user.paste(text);
    await waitFor(() => expect(usersAsked()).toHaveLength(1));
    expect(new URL(usersAsked()[0]!, 'http://x').searchParams.get('q')).toBe(text);
  });

  test('a text that is not asked for says how people are found', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('combobox'));
    await user.paste('jsmith42');
    expect(await screen.findByText(/whole address/)).toBeTruthy();
  });

  test('a secret is no trace', () => {
    for (const text of ['odk_abcdefgh', 'sk-abcdefgh', 'sk_live_abcdef', 'whsec_abcdefgh']) {
      expect(isSecret(text)).toBe(true);
      expect(idTarget(text, () => true)).toBeUndefined();
    }
    expect(isSecret('skill-build')).toBe(false);
  });
});

describe('actions', () => {
  test('each is there for the roles that hold its permission, and leads to a page', () => {
    const of = (role: string) =>
      actions((permission) => can(role, permission)).map((one) => one.id);
    expect(of('reader')).toEqual(['call']);
    expect(of('developer')).toEqual(['call', 'key', 'name', 'rule']);
    expect(of('admin')).toEqual([
      'call',
      'key',
      'name',
      'rule',
      'invite',
      'user',
      'client',
      'provider',
      'model',
      'guard',
      'ceiling',
    ]);
    expect(of('owner')).toEqual(of('admin'));
  });

  test('opens the form, once: the address does not keep it', async () => {
    const { user } = await open('developer');
    await user.keyboard('make a key');
    await waitFor(() => expect(options()).toEqual(['Make a key']));
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Make a key' })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/console/keys');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
  });

  test('the address opens no form without the permission', async () => {
    await show(log, '/keys?new=1', 'reader');
    await waitFor(() => expect(window.location.search).toBe(''));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
