// @vitest-environment jsdom
// Installations that leave a product out. The whole console is drawn from the answer of
// /odin/v1/install on, each page that stays is opened, and no request may go to what is off.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { createQueryClient } from '../api/query';
import { i18n } from '../i18n';
import { Root } from '../Root';
import { isBuilt, pages } from '../router';
import { actions } from './actions';
import { at, heimdall, signedIn } from '../test/fake';
import { held, ids } from '../test/held';

const { server, log } = heimdall();
const everything = () => true;
const every = ['heimdall', 'odin', 'huginn', 'saga', 'muninn', 'yggdrasil', 'draupnir'];
/** The requests of the console, and those of them that went to a product that is off. */
const asked: string[] = [];
const wrong: string[] = [];
let on: readonly string[] | undefined = every;

const id = '01hzzzzzzzzzzzzzzzzzzzzzzz';
const user = {
  id: `usr_${id}`,
  email: 'ben@example.com',
  display_name: 'Ben',
  status: 'active',
  role: 'developer',
  groups: [],
  email_verified: true,
  locale: null,
  attributes: {},
  created_at: '2026-01-02T03:04:05Z',
  last_signin_at: null,
  version: 1,
  sign_in: { password: true, passkeys: 0, providers: [], totp: false },
};
const group = { id: `grp_${id}`, name: 'Sales', members: 1, created_at: '2026-01-02T03:04:05Z' };
const client = {
  id: `cli_${id}`,
  name: 'Desk',
  kind: 'public',
  first_party: false,
  tool: false,
  direct_signin: false,
  own_app: false,
  enabled: true,
  version: 1,
  redirect_uris: ['https://desk.example.com/back'],
  logout_uris: [],
  allowed_origins: [],
  scopes: ['openid', 'huginn.call', 'muninn.user'],
};
const key = {
  id: `key_${id}`,
  name: 'Robot',
  hint: 'odk_1',
  owner: 'installation',
  created_by: user.id,
  scopes: ['huginn.call'],
};
const setting = (product: string) => ({
  name: `${product}.example`,
  product,
  type: 'string',
  value: 'x',
  default: 'x',
  version: 1,
  locked: false,
  description: 'An example.',
});

/** What Odin and Heimdall answer here; with test/held.ts, and everything else is not found. */
const answers: Record<string, () => unknown> = {
  '/odin/v1/install': () => ({ state: 'installed', version: '1.0.0', ...(on && { products: on }) }),
  '/odin/v1/alerts': () => ({ alerts: [], next_cursor: null }),
  '/odin/v1/events': () => ({ events: [], next_cursor: null }),
  '/odin/v1/webhooks': () => ({ webhooks: [] }),
  '/odin/v1/resources': () => ({ resources: [] }),
  '/odin/v1/settings': () => ({
    settings: ['odin', 'huginn', 'saga', 'muninn'].map(setting),
  }),
  '/heimdall/v1/users': () => ({ users: [user], next_cursor: null }),
  [`/heimdall/v1/users/${user.id}`]: () => user,
  [`/heimdall/v1/users/${user.id}/keys`]: () => ({ keys: [] }),
  [`/heimdall/v1/users/${user.id}/sessions`]: () => ({ sessions: [] }),
  '/heimdall/v1/groups': () => ({ groups: [group] }),
  '/heimdall/v1/clients': () => ({ clients: [client] }),
  '/heimdall/v1/members': () => ({ members: [{ user, role: 'developer' }], next_cursor: null }),
  '/heimdall/v1/keys': () => ({ keys: [key], next_cursor: null }),
};

const catchAll = () =>
  http.all(at('/:product/v1/*'), ({ request, params }) => {
    const { pathname } = new URL(request.url);
    const product = String(params['product']);
    asked.push(pathname);
    if (on && !on.includes(product)) wrong.push(pathname);
    const answer = answers[pathname]?.() ?? held[pathname];
    return answer
      ? HttpResponse.json(answer)
      : HttpResponse.json(
          { error: { code: 'not_found', message: 'no', request_id: 'rqs_1' } },
          { status: 404 },
        );
  });

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  document.documentElement.lang = 'en';
});
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  log.role = 'owner';
  asked.length = 0;
  wrong.length = 0;
  server.use(catchAll());
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const without = (product: string) => every.filter((one) => one !== product);

async function show(path: string, patience = 1000) {
  window.history.replaceState(null, '', `/console${path}`);
  const { auth } = await signedIn();
  const queries = createQueryClient();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queries}>
        <Root auth={auth} go={vi.fn()} reload={vi.fn()} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  // A dialog of the address hides the rest from the roles.
  await screen.findByRole('navigation', { name: 'Main', hidden: true }, { timeout: patience });
  await screen.findByRole('heading', { level: 1, hidden: true });
  // Twice: what one answer brings may ask for the next.
  for (let turn = 0; turn < 2; turn += 1)
    await waitFor(
      () =>
        expect(
          queries.isFetching({
            predicate: (one) => !String(one.queryKey[1]).startsWith('install'),
          }),
        ).toBe(0),
      { timeout: 5000 },
    );
  return { ...view, user: userEvent.setup() };
}

const address = (path: string) =>
  path
    .replace('/spaces/:user', `/spaces/${ids.user}`)
    .replace('/rules/:id', `/rules/${ids.rule}`)
    .replace(/\/guards\/:id/, `/guards/${ids.guard}`)
    .replace('/ceilings/:id', `/ceilings/${ids.ceiling}`)
    .replace('/names/:id', `/names/${ids.name}`)
    .replace('/models/:id', `/models/${ids.model}`)
    .replace('/providers/:id', `/providers/${ids.provider}`)
    .replace('/traces/:id', `/traces/${ids.trace}`)
    .replace('/sessions/:id', `/sessions/${ids.session}`)
    .replace('/shared/:id', `/shared/${ids.shared}`)
    .replace('/users/:id', `/users/${user.id}`)
    .replace('/groups/:id', `/groups/${group.id}`)
    .replace('/clients/:id', `/clients/${client.id}`)
    .replace('/keys/:id', `/keys/${key.id}`)
    .replace('/settings/:product', '/settings/odin')
    .replace(/:\w+/, id);

const main = () => screen.getByRole('navigation', { name: 'Main' });
/** The menu of the member, at the foot of the sidebar. */
const own = () => screen.getAllByRole('button', { name: /Owner/ })[0]!;
const places = () =>
  within(main())
    .getAllByRole('link')
    .map((link) => link.textContent);

const full = [
  'Overview',
  'Traces',
  'Quality',
  'Models',
  'Rules and guards',
  'Spending',
  'People',
  'Keys and apps',
  'Data',
  'Settings',
];

const cases = [
  { product: 'huginn', gone: ['Models', 'Rules and guards', 'Spending'] },
  { product: 'saga', gone: ['Traces', 'Quality'] },
  { product: 'muninn', gone: ['Data'] },
  { product: 'draupnir', gone: [] },
];

describe.each(cases)('without $product', ({ product, gone }) => {
  const off = pages.filter((row) => row.products.some((one) => one === product));
  const stay = pages.filter((row) => isBuilt(row) && !off.includes(row));

  /** No link of the document leads to a page of the product that is off. */
  const noLink = (from: string) => {
    const hrefs = [...document.querySelectorAll('a[href^="/console/"]')].map(
      (link) => link.getAttribute('href')!.slice('/console'.length).split('?')[0]!,
    );
    for (const row of off) {
      const shape = new RegExp(`^${row.path.replace(/:\w+/g, '[^/]+')}$`);
      expect(
        hrefs.filter((href) => shape.test(href)),
        `on ${from}`,
      ).toEqual([]);
    }
  };

  beforeEach(() => {
    on = without(product);
  });

  test('the places and the command menu leave it out', async () => {
    const view = await show('/');
    expect(places()).toEqual(full.filter((one) => !gone.includes(one)));
    await view.user.click(screen.getAllByRole('button', { name: /Search/ })[0]!);
    const menu = await screen.findByRole('dialog');
    for (const row of off.filter((one) => one.listed))
      expect(within(menu).queryByText(i18n.t(`nav.${row.label}`), { exact: true })).toBeNull();
    // The group "Do": no action leads to a page that is off.
    for (const one of actions(() => true, everything)) {
      const path = one.to.split('?')[0]!;
      const page = pages.find((row) => row.path === path)!;
      if (off.includes(page))
        expect(within(menu).queryByText(i18n.t(`common.action.${one.id}`))).toBeNull();
    }
    expect(wrong).toEqual([]);
  });

  test('every page that stays asks it nothing and leads to none of its pages', async () => {
    for (const row of stay) {
      const view = await show(address(row.path));
      expect(screen.queryByText('This part is not installed.'), row.path).toBeNull();
      noLink(row.path);
      expect(wrong, row.path).toEqual([]);
      view.unmount();
    }
  }, 120_000);

  test('a page of it, typed by hand, is not found and asks nothing of it', async () => {
    for (const row of off) {
      const view = await show(address(row.path));
      screen.getByText('This part is not installed.');
      screen.getByRole('heading', { level: 1, name: 'There is no such page' });
      expect(wrong, row.path).toEqual([]);
      view.unmount();
    }
  }, 60_000);
});

// What each page holds when the products have data: its address, and a text that only the data says.
const filled: [page: string, says: string | RegExp][] = [
  ['/users', 'Ben'],
  ['/keys', 'Robot'],
  ['/names/:id', 'support-reply'],
  ['/models/:id', 'demo-large'],
  ['/providers/:id', 'Demo provider'],
  ['/rules', 'Tools only'],
  ['/rules/:id', 'Tools only'],
  ['/guards', 'Addresses'],
  ['/guards/:id', 'Addresses'],
  ['/guards/:id/edit', 'Addresses'],
  ['/ceilings', /Ben/],
  ['/ceilings/:id', /Ben/],
  ['/traces', 'answer a customer'],
  ['/traces/:id', 'answer a customer'],
  ['/sessions', /ses_1/],
  ['/sessions/:id', 'answer a customer'],
  ['/prompts', 'greeting'],
  ['/spaces/:user', /2 MB/],
  ['/shared', 'Handbook'],
];

describe.each(cases)('with data, without $product', ({ product }) => {
  beforeEach(() => {
    on = without(product);
  });

  test('the pages that stay show it, and ask and link nothing of what is off', async () => {
    const off = pages.filter((row) => row.products.some((one) => one === product));
    const stay = filled.filter(([page]) => !off.some((row) => row.path === page));
    expect(stay.length).toBeGreaterThan(3);
    for (const [page, says] of stay) {
      const view = await show(address(page));
      const said = () => [
        ...screen.queryAllByText(says, { exact: false }),
        ...screen.queryAllByDisplayValue(says),
      ];
      await waitFor(() => expect(said(), page).not.toEqual([]));
      // Neither the state of a page that could not be read, nor the alert of one.
      expect(screen.queryByRole('button', { name: 'Try again' }), page).toBeNull();
      expect(screen.queryByText('This part is not installed.'), page).toBeNull();
      const hrefs = [...document.querySelectorAll('a[href^="/console/"]')].map(
        (link) => link.getAttribute('href')!.slice('/console'.length).split('?')[0]!,
      );
      for (const row of off) {
        const shape = new RegExp(`^${row.path.replace(/:\w+/g, '[^/]+')}$`);
        expect(
          hrefs.filter((href) => shape.test(href)),
          page,
        ).toEqual([]);
      }
      expect(wrong, page).toEqual([]);
      view.unmount();
    }
  }, 120_000);
});

describe('the parts that are left out', () => {
  // The card of the tries on past calls, in both editors.
  test.each([
    { list: every, cards: 1 },
    { list: without('saga'), cards: 0 },
  ])('the tries on past calls are there only with saga', async ({ list, cards }) => {
    on = list;
    for (const page of ['/rules/:id', '/guards/:id/edit']) {
      const view = await show(address(page));
      await screen.findByDisplayValue(/Tools only|Addresses/);
      expect(screen.queryAllByRole('heading', { name: 'On past calls' }), page).toHaveLength(cards);
      view.unmount();
    }
  });

  test('the trace of a refused call offers its next step only with huginn', async () => {
    for (const [list, links] of [
      [every, 1],
      [without('huginn'), 0],
    ] as const) {
      on = list;
      const view = await show(`/traces/${ids.trace}`);
      await screen.findByRole('tree');
      const next = [...document.querySelectorAll('a[href="/console/rules"]')].filter(
        (link) => !link.closest('nav'),
      );
      expect(next).toHaveLength(links);
      view.unmount();
    }
  });

  const card = (name: string) => screen.queryByRole('heading', { name });

  test('without huginn the overview has no figures and no ceilings', async () => {
    on = without('huginn');
    await show('/');
    expect(card('Ceilings')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Last 24 hours' })).toBeNull();
    expect(wrong).toEqual([]);
  });

  test.each([
    { list: every, buttons: 1 },
    { list: without('huginn'), buttons: 0 },
  ])('chosen days without a call offer one only with huginn', async ({ list, buttons }) => {
    on = list;
    server.use(
      http.get(at('/saga/v1/traces'), () => HttpResponse.json({ traces: [], next_cursor: null })),
    );
    await show('/traces?from=2026-01-01T00%3A00%3A00Z&to=2026-01-02T00%3A00%3A00Z');
    await screen.findByText('No call in these days');
    expect(screen.queryAllByRole('link', { name: 'Make a call' })).toHaveLength(buttons);
  });

  test('without saga the first call has two steps', async () => {
    on = without('saga');
    await show('/start');
    screen.getByText('Make a key and call a model by its name.');
    expect(screen.queryByText(/See the trace/)).toBeNull();
    expect(wrong).toEqual([]);
  });

  test.each(['huginn', 'saga', 'muninn'])('without %s its settings are not there', async (name) => {
    on = without(name);
    const view = await show('/settings');
    const products = screen.getByRole('navigation', { name: 'Products' });
    expect(within(products).getAllByRole('link')).toHaveLength(3);
    view.unmount();
    await show(`/settings/${name}`);
    screen.getByText('This part is not installed.');
  });

  test('without huginn and muninn a group has no list of what uses it', async () => {
    on = without('huginn').filter((one) => one !== 'muninn');
    await show(`/groups/${group.id}`);
    expect(screen.queryByText('Used by')).toBeNull();
    expect(wrong).toEqual([]);
  });

  test('a scope of a product that is off is not offered, and one already given is marked', async () => {
    on = without('huginn');
    const call = "Call AI models in the user's name; counts against the user's limits";
    const view = await show(`/clients/${client.id}`);
    screen.getByText(`${call} (not installed)`);
    await view.user.click(screen.getByRole('button', { name: 'Edit' }));
    screen.getByRole('checkbox', { name: `${call} (not installed)` });
    view.unmount();

    const keys = await show(`/keys/${key.id}`);
    await screen.findByRole('dialog');
    screen.getByText('huginn.call (not installed)');
    keys.unmount();

    const made = await show('/keys?new=1');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('checkbox').length).toBeGreaterThan(0);
    expect(within(dialog).queryByRole('checkbox', { name: /^huginn\./ })).toBeNull();
    made.unmount();
  });

  test.each([
    { list: every, shown: 1 },
    { list: without('draupnir'), shown: 0 },
  ])('the settings of the portal are there only with draupnir', async ({ list, shown }) => {
    on = list;
    server.use(
      http.get(at('/odin/v1/settings'), () =>
        HttpResponse.json({
          settings: [setting('odin'), { ...setting('odin'), name: 'odin.portal.title' }],
        }),
      ),
    );
    await show('/settings/odin');
    await screen.findAllByText('odin.example', { exact: false });
    expect(screen.queryAllByText('odin.portal.title', { exact: false }).length > 0).toBe(shown > 0);
  });

  test('without draupnir there is no way to the portal', async () => {
    on = without('draupnir');
    const view = await show('/');
    await view.user.click(own());
    screen.getByRole('menuitem', { name: 'Sign out' });
    expect(screen.queryByRole('menuitem', { name: 'My account' })).toBeNull();
  });
});

describe('a first read of the installation that fails', () => {
  const places502 = () => new HttpResponse(null, { status: 502 });

  test.each([
    { how: 'an answer of 502', answer: places502 },
    { how: 'a network error', answer: () => HttpResponse.error() },
    {
      how: 'no answer within the time limit',
      answer: async () => {
        await delay('infinite');
        return places502();
      },
    },
  ])(
    'locks nobody out after $how, and what is off goes later',
    async ({ answer }) => {
      on = undefined;
      const revoked: string[] = [];
      server.use(
        http.get(at('/odin/v1/install'), answer),
        http.delete(at('/heimdall/v1/keys/:id'), ({ params }) => {
          revoked.push(String(params['id']));
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const view = await show('/members', 8000);
      expect(places()).toEqual(full);
      screen.getByText('Odin does not answer.', { exact: false });
      await screen.findByText('ben@example.com', { exact: false });
      await view.user.click(within(main()).getByRole('link', { name: 'Keys and apps' }));
      await view.user.click(await screen.findByRole('button', { name: 'Revoke Robot' }));
      await view.user.type(screen.getByRole('textbox', { name: /to confirm/ }), 'Robot');
      await view.user.click(screen.getByRole('button', { name: 'Revoke' }));
      await waitFor(() => expect(revoked).toEqual([key.id]));

      // The question is asked again, and the answer now says that Muninn is off.
      on = without('muninn');
      server.resetHandlers();
      server.use(catchAll());
      await waitFor(() => expect(places()).not.toContain('Data'), { timeout: 12_000 });
      expect(screen.queryByText('Odin does not answer.', { exact: false })).toBeNull();
    },
    30_000,
  );
});

describe.each([
  { said: 'all products', list: every },
  { said: 'an older server without a list', list: undefined },
])('with $said', ({ list }) => {
  beforeEach(() => {
    on = list;
  });

  test('nothing is missing', async () => {
    const view = await show('/');
    expect(places()).toEqual(full);
    screen.getByRole('button', { name: 'Last 24 hours' });
    await view.user.click(own());
    screen.getByRole('menuitem', { name: 'My account' });
    expect(asked.some((path) => path.startsWith('/huginn/'))).toBe(true);
  });

  test('every page opens', async () => {
    for (const row of pages) {
      const view = await show(address(row.path));
      expect(screen.queryByText('This part is not installed.'), row.path).toBeNull();
      view.unmount();
    }
  }, 120_000);
});
