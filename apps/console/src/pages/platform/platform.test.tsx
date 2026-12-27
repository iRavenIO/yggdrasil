// @vitest-environment jsdom
// The Platform pages against a fake server. Each rule of them has a test here.
import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { holdsText } from '../../shell/held';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { fill, pieces } from './mail-preview';
import { logoAllowed } from './values';

const { server, log } = heimdall();

/** Every request with its body, so that what is sent later can be looked at. */
const sent: { method: string; path: string; search: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/odin/v1/')) return;
  const entry = { method: request.method, path: url.pathname, search: url.search, body: '' };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const writes = () => sent.filter((one) => one.method !== 'GET');

// Colours of made-up settings, not of the console.
const hex = (digits: string) => `#${digits}`;

const none = { min: null, max: null, allowed: null, format: null, max_items: null };
const setting = (name: string, type: string, value: unknown, more: object = {}) => ({
  name,
  product: name.split('.')[0],
  type,
  value,
  default: value,
  limits: none,
  write_role: 'admin',
  locked: false,
  is_set: false,
  version: 3,
  updated_by: null,
  updated_at: null,
  ...more,
});

const hook = (more: object = {}) => ({
  id: 'whk_1',
  url: 'https://hooks.example.test',
  url_shortened: false,
  types: ['heimdall.user.'],
  enabled: true,
  failing_since: null,
  may_reach_inside: false,
  version: 2,
  created_by: 'usr_1',
  created_at: '2026-12-01T10:00:00Z',
  ...more,
});

let settings: object[] = [];
let hooks: object[] = [];
let mailStatus = 'ok';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  sent.length = 0;
  mailStatus = 'ok';
  hooks = [hook()];
  settings = [
    setting('odin.events.keep_days', 'number', 500, {
      default: 400,
      limits: { ...none, min: 30, max: 3650 },
    }),
    setting('odin.alerts.mail_roles', 'list', ['owner'], {
      limits: { ...none, allowed: ['owner', 'admin'], max_items: 2 },
    }),
    setting('odin.net.allow_private', 'bool', true, { locked: true }),
    setting('odin.later.thing', 'colour_wheel', { a: 'http://evil.example' }),
    setting('odin.later.text', 'text', 'x', { limits: { ...none, format: 'moon_phase' } }),
    setting('odin.later.owner', 'text', 'x', { write_role: 'owner' }),
    setting('odin.later.secret', 'secret', null, { is_set: true }),
    setting('odin.brand.name', 'text', 'Odin'),
    setting('odin.brand.logo_url', 'text', '', { limits: { ...none, format: 'url' } }),
    setting('odin.brand.color', 'text', hex('4f46e5'), {
      limits: { ...none, format: 'hex_color' },
    }),
    setting('odin.portal.home', 'text', 'safe'),
  ];
  server.use(
    ...around(),
    http.get(at('/odin/v1/settings'), () => json({ settings })),
    http.put(at('/odin/v1/settings/:name'), () => json({})),
    http.delete(at('/odin/v1/settings/:name'), () => json({})),
    http.get(at('/odin/v1/webhooks'), () => json({ webhooks: hooks })),
    http.get(at('/odin/v1/resources'), () =>
      json({
        resources: [
          { name: 'mail', kind: 'setting', fields: {}, status: mailStatus, last_test: null },
        ],
      }),
    ),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const group = (name: string) => screen.findByRole('group', { name });
const button = (inside: HTMLElement, name: RegExp) => within(inside).getByRole('button', { name });

const off = (element: HTMLElement) =>
  element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true';
const valueOf = (element: HTMLElement) => element.getAttribute('value');

describe('settings', () => {
  test('a number keeps its limits, names its default and can be reset', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const days = await group('Days events are kept');
    const box = within(days).getByRole('spinbutton');
    await user.clear(box);
    await user.type(box, '5');
    await user.tab();
    expect(within(days).getByText('At least 30.')).toBeTruthy();
    expect(off(button(days, /^Save/))).toBe(true);
    expect(within(days).getByText('Default: 400')).toBeTruthy();
    await user.click(button(days, /^Reset/));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'DELETE', search: '?if_version=3' });
    await accessible();
  });

  test('a list takes only what is allowed', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const roles = await group('Roles that are mailed about alerts');
    await user.type(within(roles).getByRole('textbox'), 'reader{Enter}');
    expect(within(roles).getByText('reader is not one of: owner, admin.')).toBeTruthy();
    expect(off(button(roles, /^Save/))).toBe(true);
  });

  test('a locked one is disabled and says why', async () => {
    await show(log, '/settings', 'owner');
    const net = await group('Allow addresses of the private network');
    expect(off(within(net).getByRole('switch'))).toBe(true);
    expect(within(net).getByText('Set by the deployment')).toBeTruthy();
  });

  test('an unknown type and an unknown format show and break nothing', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const wheel = await group('odin.later.thing');
    expect(within(wheel).getByText(/cannot change a setting of this kind/)).toBeTruthy();
    expect(within(wheel).queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(within(wheel).queryByRole('link')).toBeNull();
    const text = await group('odin.later.text');
    await user.type(within(text).getByRole('textbox'), 'y');
    expect(off(button(text, /^Save/))).toBe(false);
  });

  test('every write names its version; a conflict keeps what was typed', async () => {
    server.use(
      http.put(at('/odin/v1/settings/:name'), () => failure(409, 'version_conflict'), {
        once: true,
      }),
    );
    const { user } = await show(log, '/settings', 'admin');
    const text = await group('odin.later.text');
    await user.type(within(text).getByRole('textbox'), 'yz');
    settings = settings.map((one) => ({ ...one, version: 4 }));
    await user.click(button(text, /^Save/));
    expect(await within(text).findByText(/What you typed is kept/)).toBeTruthy();
    expect(valueOf(within(text).getByRole('textbox'))).toBe('xyz');
    await user.click(button(text, /^Save/));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((one) => JSON.parse(one.body).if_version)).toEqual([3, 4]);
  });

  test('a refused group names the field that the server names', async () => {
    server.use(
      http.put(at('/odin/v1/settings/:name'), () =>
        failure(400, 'setting_invalid', { name: 'odin.events.keep_days', rule: 'at_least_one' }),
      ),
    );
    const { user } = await show(log, '/settings', 'admin');
    const text = await group('odin.later.text');
    await user.type(within(text).getByRole('textbox'), 'y');
    await user.click(button(text, /^Save/));
    expect((await within(text).findByRole('alert')).textContent).toBe(
      'Days events are kept was refused: at_least_one',
    );
  });

  test('a secret is sent once and is nowhere afterwards', async () => {
    const { user, client } = await show(log, '/settings', 'admin');
    const secret = await group('odin.later.secret');
    await user.click(button(secret, /Replace/));
    await user.type(secret.querySelector('input[type=password]')!, 'S3CRET');
    await user.click(button(secret, /^Save/));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(writes()[0]!.body).toContain('S3CRET'));
    await waitFor(() => expect(document.querySelector('input[type=password]')).toBeNull());
    const other = await group('odin.later.text');
    await user.type(within(other).getByRole('textbox'), 'y');
    await user.click(button(other, /^Save/));
    await waitFor(() => expect(writes()).toHaveLength(2));
    await waitFor(() => expect(writes()[1]!.body).not.toBe(''));
    const later = sent.slice(sent.indexOf(writes()[0]!) + 1);
    expect(JSON.stringify(later)).not.toContain('S3CRET');
    expect(window.location.href).not.toContain('S3CRET');
    const kept = [client.getQueryCache(), client.getMutationCache()].map((cache) =>
      JSON.stringify(cache.getAll().map((one) => one.state)),
    );
    expect(kept.join()).not.toContain('S3CRET');
    expect(JSON.stringify({ ...window.sessionStorage, ...window.localStorage })).not.toContain(
      'S3CRET',
    );
  });

  test('a reader changes nothing and is told the role; an admin not the owner’s', async () => {
    await show(log, '/settings', 'reader');
    const days = await group('Days events are kept');
    expect(off(within(days).getByRole('spinbutton'))).toBe(true);
    expect(within(days).getByText('Changing this needs the Admin role.')).toBeTruthy();
    expect(within(days).queryByRole('button', { name: /^(Save|Reset)/ })).toBeNull();
  });

  test('a setting of the owner is disabled for an admin', async () => {
    await show(log, '/settings', 'admin');
    const mine = await group('odin.later.owner');
    expect(off(within(mine).getByRole('textbox'))).toBe(true);
    expect(within(mine).getByText('Changing this needs the Owner role.')).toBeTruthy();
  });

  test('the portal page holds the portal settings only', async () => {
    await show(log, '/portal', 'admin');
    await group('Where a signed-in user lands');
    expect(screen.queryByRole('group', { name: 'Name' })).toBeNull();
    await accessible();
  });
});

describe('brand', () => {
  test('tells a colour that cannot be read and loads no typed address', async () => {
    const { user } = await show(log, '/brand', 'admin');
    const color = within(await group('Colour')).getByRole('textbox');
    // Pale, and the default of the design: ink is read on both.
    for (const good of ['fefefe', 'ff8a5c']) {
      await user.clear(color);
      await user.type(color, hex(good));
      expect(screen.queryByText(/too little contrast/), good).toBeNull();
    }
    await user.clear(color);
    await user.type(color, hex('7a7a7a'));
    expect(await screen.findByText(/too little contrast/)).toBeTruthy();
    const logo = within(await group('Logo address'));
    await user.type(logo.getByRole('textbox'), 'https://elsewhere.example/a.png');
    const preview = screen.getByRole('region', { name: 'Sample' });
    expect(preview.querySelector('img')).toBeNull();
    await accessible();
  });

  test('the logo address is one the content policy takes', async () => {
    for (const good of ['', '/a.png', 'https://a.test/x', 'http://localhost:1/x']) {
      expect(logoAllowed(good)).toBe(true);
    }
    for (const bad of ['http://a.test/x', '//a.test', 'data:image/png,x', 'https://u@a.test/']) {
      expect(logoAllowed(bad)).toBe(false);
    }
    const { user } = await show(log, '/brand', 'admin');
    const logo = await group('Logo address');
    await user.type(within(logo).getByRole('textbox'), 'http://a.test/x.png');
    expect(off(button(logo, /^Save/))).toBe(true);
  });
});

describe('webhooks', () => {
  test('the secret is shown once and leaves no trace', async () => {
    server.use(
      http.post(at('/odin/v1/webhooks'), () => json({ ...hook(), secret: 'whs_ONCE' }, 201)),
    );
    const { user, client } = await show(log, '/webhooks', 'developer');
    await user.type((await screen.findAllByLabelText('Address'))[0]!, 'https://a.test/h');
    await user.type(screen.getAllByRole('textbox', { name: 'Event types' })[0]!, 'odin.{Enter}');
    await user.click(screen.getByRole('button', { name: 'Add endpoint' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('whs_ONCE')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'I have kept it' }));
    await waitFor(() => expect(screen.queryByText('whs_ONCE')).toBeNull());
    expect(document.body.innerHTML).not.toContain('whs_ONCE');
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((one) => one.state),
      ),
    ).not.toContain('whs_ONCE');
  });

  test('a shortened address and the limit are said in words', async () => {
    hooks = [hook({ url_shortened: true })];
    server.use(http.post(at('/odin/v1/webhooks'), () => failure(409, 'webhook_limit')));
    const { user } = await show(log, '/webhooks', 'developer');
    expect(await screen.findByText(/Part of this address is hidden from your role\./)).toBeTruthy();
    await user.type(screen.getAllByLabelText('Address')[0]!, 'https://a.test/h');
    await user.type(screen.getAllByRole('textbox', { name: 'Event types' })[0]!, 'odin.{Enter}');
    await user.click(screen.getByRole('button', { name: 'Add endpoint' }));
    expect(await screen.findByText(/already 20 endpoints/)).toBeTruthy();
    await accessible();
  });

  test('a test and a switch keep a typed address unsaved, and Save ends that', async () => {
    hooks = [hook()];
    server.use(
      http.post(at('/odin/v1/webhooks/whk_1/test'), () => json({ status: 200, duration_ms: 7 })),
      http.patch(at('/odin/v1/webhooks/whk_1'), () => json(hook())),
    );
    const { user } = await show(log, '/webhooks', 'developer');
    const card = await screen.findByRole('region', { name: 'https://hooks.example.test' });
    await user.type(within(card).getByLabelText('Address'), '/new');
    await user.click(within(card).getByRole('button', { name: 'Send a test' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await user.click(within(card).getByRole('switch'));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(holdsText()).toBe(true);
    await user.click(within(card).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(holdsText()).toBe(false));
  });

  test('a switched off endpoint is seen, a failing test says why, a change names its version', async () => {
    hooks = [hook({ enabled: false, failing_since: '2026-12-18T10:00:00Z' })];
    server.use(
      http.post(at('/odin/v1/webhooks/whk_1/test'), () => json({ status: 500, duration_ms: 7 })),
      http.patch(at('/odin/v1/webhooks/whk_1'), () => failure(409, 'version_conflict')),
    );
    const { user } = await show(log, '/webhooks', 'developer');
    expect(await screen.findByText(/Switched off after failures since/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Send a test' }));
    expect(await screen.findByText(/answered with status 500/)).toBeTruthy();
    const card = screen.getByRole('region', { name: 'https://hooks.example.test' });
    const address = within(card).getByLabelText('Address');
    await user.type(address, '/new');
    await user.click(within(card).getByRole('button', { name: 'Save changes' }));
    expect(await within(card).findByText(/What you typed is kept/)).toBeTruthy();
    expect(valueOf(address)).toBe('https://hooks.example.test/new');
    await waitFor(() => expect(JSON.parse(writes().at(-1)!.body)).toMatchObject({ version: 2 }));
  });

  test('deliveries show their fault', async () => {
    server.use(
      http.get(at('/odin/v1/webhooks/whk_1/deliveries'), () =>
        json({
          deliveries: [
            { id: 'whd_1', at: '2026-12-18T10:00:00Z', status: 0, duration_ms: 10000, tries: 8 },
          ],
        }),
      ),
    );
    await show(log, '/webhooks/whk_1', 'reader');
    const table = await screen.findByRole('table', { name: 'Deliveries' });
    for (const words of ['Not delivered', 'Nothing answered', '8']) {
      expect(await within(table).findByText(words)).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();
    expect(screen.getByText('Changing this needs the Developer role.')).toBeTruthy();
  });
});

describe('documents', () => {
  const policy = (more: object = {}) => ({
    name: 'example.policy',
    label: 'Rules of the app',
    version: 7,
    empty: false,
    media_type: 'application/json',
    size: 1200,
    updated_by: null,
    updated_at: '2026-12-18T10:00:00Z',
    ...more,
  });
  const list = (...documents: object[]) =>
    http.get(at('/odin/v1/documents'), () => json({ documents }));
  const card = () => screen.findByRole('region', { name: 'Rules of the app' });
  const pick = async (user: { upload: (to: HTMLElement, file: File) => Promise<void> }) =>
    user.upload(
      document.querySelector<HTMLElement>('input[type="file"]')!,
      new File(['{"a":1}'], 'rules.json', { type: 'application/json' }),
    );

  test('a file is written over the version that the page shows, as it is', async () => {
    let match: string | null = null;
    let type: string | null = null;
    server.use(
      list(policy()),
      http.put(at('/odin/v1/documents/example.policy'), ({ request }) => {
        match = request.headers.get('If-Match');
        type = request.headers.get('Content-Type');
        return json(policy({ version: 8 }));
      }),
    );
    const { user } = await show(log, '/documents', 'admin');
    const write = within(await card()).getByRole('button', { name: 'Write' });
    expect(write).toHaveProperty('disabled', true);
    await pick(user);
    await user.click(write);
    expect(await screen.findByText('The new content is there for every app.')).toBeTruthy();
    expect([match, type]).toEqual(['"7"', 'application/json']);
    expect(writes().at(-1)!.body).toBe('{"a":1}');
    await accessible();
  });

  test('when somebody else wrote first, nothing is written and the page says so', async () => {
    server.use(
      list(policy()),
      http.put(at('/odin/v1/documents/example.policy'), () => failure(409, 'version_conflict')),
    );
    const { user } = await show(log, '/documents', 'owner');
    await card();
    await pick(user);
    await user.click(screen.getByRole('button', { name: 'Write' }));
    expect(await screen.findByText(/Somebody else wrote first/)).toBeTruthy();
    expect(screen.queryByText('The new content is there for every app.')).toBeNull();
  });

  test('earlier versions are listed, and an empty one cannot be downloaded', async () => {
    server.use(
      list(policy()),
      http.get(at('/odin/v1/documents/example.policy/versions'), () =>
        json({ versions: [policy(), policy({ version: 6, empty: true, size: 0 })] }),
      ),
    );
    const { user } = await show(log, '/documents', 'admin');
    await user.click(within(await card()).getByRole('button', { name: 'Earlier versions' }));
    const table = await screen.findByRole('table', { name: 'Versions of Rules of the app' });
    expect(within(table).getAllByRole('button')).toHaveLength(1);
    expect(within(table).getByText('Empty')).toBeTruthy();
  });

  test('without documents the page says who names them, and a developer has no page', async () => {
    server.use(list());
    const { unmount } = await show(log, '/documents', 'admin');
    expect(await screen.findByText('This installation has no documents')).toBeTruthy();
    unmount();
    await show(log, '/documents', 'developer');
    expect(screen.queryByRole('link', { name: 'Documents' })).toBeNull();
    expect(screen.queryByText('This installation has no documents')).toBeNull();
  });
});

describe('events', () => {
  test('what an event holds is text only, and bounded', async () => {
    const data = {
      link: 'https://evil.example/x',
      html: '<img src=x onerror=alert(1)>',
      many: Array.from({ length: 50000 }, (_, i) => `row-${i}`),
    };
    server.use(
      http.get(at('/odin/v1/events'), () =>
        json({
          events: [{ id: 'evt_1', at: '2026-12-18T10:00:00Z', type: 'odin.x.y', data }],
          next_cursor: null,
        }),
      ),
    );
    const { user } = await show(log, '/events', 'reader');
    await user.click(await screen.findByText('odin.x.y'));
    const drawer = await screen.findByRole('dialog');
    expect(drawer.querySelectorAll('a, img, script, iframe')).toHaveLength(0);
    expect(drawer.textContent).not.toContain('row-49999');
  });
});

describe('mail', () => {
  test('says that mail is not set up', async () => {
    mailStatus = 'unset';
    await show(log, '/mail', 'owner');
    expect(await screen.findByText(/Mail is not set up/)).toBeTruthy();
  });

  test('previews the words of a mail, with nothing that runs, loads or opens', async () => {
    await show(log, '/mail', 'admin');
    const preview = await screen.findByRole('group', { name: 'Preview of the mail' });
    expect(preview.textContent).not.toBe('');
    expect(preview.querySelector('iframe, a, img, style, script, button')).toBeNull();
    for (const one of preview.querySelectorAll('*'))
      expect(one.getAttributeNames().filter((name) => name !== 'class')).toEqual([]);
    expect(await screen.findByText('Changing this needs the Owner role.')).toBeTruthy();
    // An admin may test the server, and only the owner saves it.
    expect(await screen.findByRole('button', { name: 'Test' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  test('only the text of a template is taken, and values stay text', () => {
    const made = pieces(
      `<html><head><base href="//a"><meta http-equiv="refresh" content="0;url=//a"><style>p{}</style></head><body onload="x()" background="//a"><script>x</script><h1 onclick="x()">Hello</h1><p>Some<script>x</script> words<img src="//a"></p><p><a href="//a">l</a></p><iframe srcdoc="<p>in</p>"></iframe><p>${fill('{{v}}', { v: '<script>y</script>' }, true)}</p></body></html>`,
    );
    expect(made).toEqual([
      { kind: 'title', text: 'Hello' },
      { kind: 'text', text: 'Some words' },
      { kind: 'link', text: 'l' },
      // A value with marks in it is a text of the mail, not an element.
      { kind: 'text', text: '<script>y</script>' },
    ]);
  });
});

describe('a webhook and the inside of the network', () => {
  const answers = () =>
    server.use(
      http.post(at('/odin/v1/webhooks/whk_1/test'), () => json({ status: 200, duration_ms: 0 })),
      http.get(at('/odin/v1/webhooks/whk_1/deliveries'), () =>
        json({
          deliveries: [
            { id: 'dlv_1', at: '2026-12-01T10:00:00Z', status: 200, duration_ms: 0, tries: 1 },
          ],
        }),
      ),
    );

  test.each([
    [true, /May reach inside your network/],
    [false, /Reaches public addresses only/],
  ])('may_reach_inside %s is said in words', async (inside, words) => {
    hooks = [hook({ may_reach_inside: inside })];
    await show(log, '/webhooks', 'developer');
    expect(await screen.findByText(words)).toBeTruthy();
  });

  test.each([
    ['developer', true, 'Time hidden.'],
    ['developer', false, '0.00 s.'],
    ['admin', true, '0.00 s.'],
  ])('for a %s, inside %s, a duration of 0 reads %s', async (role, inside, words) => {
    hooks = [hook({ may_reach_inside: inside })];
    answers();
    const view = await show(log, '/webhooks/whk_1', role);
    const list = await screen.findByRole('table', { name: 'Deliveries' });
    expect(await within(list).findByText(words.replace(/\.$/, ''))).toBeTruthy();
    await view.user.click(screen.getByRole('button', { name: 'Send a test' }));
    expect(
      await screen.findByText(new RegExp(`status 200\\)\\. ${words.replaceAll('.', '\\.')}`)),
    ).toBeTruthy();
  });

  const refused = () => failure(400, 'invalid_request', { field: 'url' });

  test('a refused address is told at the field of a new webhook', async () => {
    server.use(http.post(at('/odin/v1/webhooks'), refused));
    const view = await show(log, '/webhooks', 'developer');
    const form = await screen.findByRole('button', { name: 'Add endpoint' });
    const field = screen.getAllByLabelText('Address')[0]!;
    await view.user.type(field, 'http://10.0.0.1/x');
    await view.user.type(screen.getAllByLabelText('Event types')[0]!, 'heimdall.{Enter}');
    await view.user.click(form);
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText(/only by somebody who may change settings/)).toBeTruthy();
  });

  test('a refused address is told at the field of a changed one', async () => {
    server.use(http.patch(at('/odin/v1/webhooks/whk_1'), refused));
    const view = await show(log, '/webhooks/whk_1', 'developer');
    const field = await screen.findByLabelText('Address');
    await view.user.type(field, 'x');
    await view.user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText(/only by somebody who may change settings/)).toBeTruthy();
  });
});
