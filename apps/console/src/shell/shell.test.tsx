// @vitest-environment jsdom
import { applyBrand } from '@iraven/odin-ui';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import axe from 'axe-core';
import { http, HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';

import { api } from '../api/client';
import { createQueryClient } from '../api/query';
import { App } from '../App';
import { AuthProvider } from '../auth/AuthProvider';
import { i18n } from '../i18n';
import { pages } from '../router';
import type { Page } from '../router';
import { at, heimdall, signedIn } from '../test/fake';
import { PageState } from './states';

vi.mock('@iraven/odin-ui', async (original) => ({
  ...(await original<typeof import('@iraven/odin-ui')>()),
  applyBrand: vi.fn(),
}));

const { server, log } = heimdall();
const asked: string[] = [];
let brand: () => Response;
let install: () => Response | Promise<Response>;
let alerts: () => Response | Promise<Response>;

const none = () => new HttpResponse(null, { status: 404 });
const open = (...list: [string, string][]) =>
  HttpResponse.json({
    alerts: list.map(([key, severity]) => ({ key, severity })),
    next_cursor: null,
  });

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  document.documentElement.lang = 'en'; // as index.html has it
});
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  log.role = 'admin';
  asked.length = 0;
  brand = none;
  install = () => HttpResponse.json({ state: 'installed', version: '1.0.0' });
  alerts = () => open();
  const count = (path: string, answer: () => Response | Promise<Response>) =>
    http.get(at(path), () => {
      asked.push(path);
      return answer();
    });
  server.use(
    count('/odin/v1/brand', () => brand()),
    count('/odin/v1/install', () => install()),
    count('/odin/v1/alerts', () => alerts()),
  );
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.mocked(applyBrand).mockClear();
  delete (document as { visibilityState?: unknown }).visibilityState;
  document.documentElement.removeAttribute('data-theme');
});
afterAll(() => server.close());

const go = vi.fn();
const reload = vi.fn();

async function show(path = '/capture', role = 'admin') {
  log.role = role;
  window.history.replaceState(null, '', `/console${path}`);
  const { auth, went } = await signedIn();
  const client = createQueryClient();
  const user = userEvent.setup();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AuthProvider auth={auth}>
          <App go={go} reload={reload} />
        </AuthProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await screen.findByRole('navigation', { name: 'Main' });
  return { ...view, user, client, went };
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const navigation = () =>
  within(screen.getByRole('navigation', { name: 'Main' }))
    .getAllByRole('link')
    .map((link) => `${link.textContent} ${link.getAttribute('href')}`);

// Written out, not computed: what each role sees.
// The places in their order, each with the address of its first tab.
const full = [
  'Overview /console',
  'Traces /console/traces',
  'Quality /console/review',
  'Models /console/names',
  'Rules and guards /console/guards',
  'Spending /console/ceilings',
  'People /console/members',
  'Keys and apps /console/keys',
  'Data /console/spaces',
  'Settings /console/settings',
];

describe('navigation', () => {
  test.each(['reader', 'developer', 'admin', 'owner'])('of the role %s', async (role) => {
    await show('/', role);
    // The count of open alerts is part of the name of the overview, not of this list.
    expect(navigation()).toEqual(full);
  });

  test('marks the page one is on', async () => {
    await show('/users');
    const main = screen.getByRole('navigation', { name: 'Main' });
    expect(within(main).getByRole('link', { current: 'page' }).textContent).toBe('People');
    const tabs = screen.getByRole('navigation', { name: 'People' });
    expect(within(tabs).getByRole('link', { current: 'page' }).textContent).toBe('Users');
  });
});

describe('pages by address', () => {
  test('/playground as reader names the role Developer', async () => {
    await show('/playground', 'reader');
    await heading('You may not open this page');
    screen.getByText('It needs the role Developer or higher.');
    expect(document.title).toBe('You may not open this page - Odin');
  });

  test('a page not built yet says so', async () => {
    await show('/capture');
    await heading('Capture');
    screen.getByText('This page is not built yet.');
    expect(document.title).toBe('Capture - Odin');
  });

  test('an unknown path has its own page', async () => {
    await show('/no/such/thing');
    await heading('There is no such page');
    expect(document.title).toBe('There is no such page - Odin');
  });

  test('every page of the table opens', async () => {
    expect(pages).toHaveLength(68);
    expect(new Set(pages.map((row) => row.path)).size).toBe(pages.length);
    for (const row of pages) {
      const view = await show(row.path.replace(/:\w+/, 'x'), 'owner');
      await screen.findByRole('heading', { level: 1 });
      expect(screen.queryByText('There is no such page')).toBeNull();
      view.unmount();
    }
  }, 60_000);
});

describe('loading a page', () => {
  const row = (path: string) => pages.find((page) => page.path === path) as Page;

  test('only the opened page is asked for', async () => {
    const loads = pages.map((page) => vi.spyOn(page, 'page'));
    await show('/keys');
    await heading('Keys');
    pages.forEach((page, i) =>
      expect(loads[i], page.path).toHaveBeenCalledTimes(page.path === '/keys' ? 1 : 0),
    );
  });

  test('a page that does not load says so and can be tried again', async () => {
    vi.spyOn(row('/keys'), 'page').mockRejectedValue(new TypeError('gone'));
    const { user } = await show('/keys');
    await heading('The page did not load');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('focus and title', () => {
  test('the first page does not take the focus; the skip link reaches the content', async () => {
    const { user } = await show('/keys');
    await heading('Keys');
    await act(() => new Promise((done) => setTimeout(done, 10)));
    expect(document.activeElement).toBe(document.body);
    await user.tab();
    expect(document.activeElement?.textContent).toBe('Skip to content');
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  test('after a navigation the heading has the focus', async () => {
    const { user } = await show('/keys');
    const main = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(main).getByRole('link', { name: 'People' }));
    await heading('Members');
    await user.click(screen.getByRole('link', { name: 'Users' }));
    const users = await heading('Users');
    await waitFor(() => expect(document.activeElement).toBe(users));
    expect(document.title).toBe('Users - Odin');
    await user.click(screen.getByRole('link', { name: 'Members' }));
    const members = await heading('Members');
    await waitFor(() => expect(document.activeElement).toBe(members));
  });
});

const id = '01j9z3k4m5n6p7q8r9s0t1v2w3';
const hex = ['#', 'aa3300'].join('');

describe('command menu', () => {
  async function type(text: string, role = 'admin') {
    const view = await show('/', role);
    await view.user.keyboard('{Control>}k{/Control}');
    await view.user.click(await screen.findByRole('combobox'));
    await view.user.paste(text);
    return view;
  }
  const options = () => screen.queryAllByRole('option').map((option) => option.textContent);

  test('opens a page by its label, and the heading has the focus', async () => {
    const { user } = await type('webho');
    expect(options()).toEqual(['Webhooks']);
    await user.keyboard('{Enter}');
    const title = await heading('Webhooks');
    await waitFor(() => expect(document.activeElement).toBe(title));
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(document.activeElement).toBe(title);
  });

  // A page that is loaded already is there before the menu has given the focus back.
  test('the heading of a page that is at hand keeps the focus', async () => {
    const { default: NotBuilt } = await import('../pages/NotBuilt');
    const row = pages.find((page) => page.path === '/webhooks') as Page;
    vi.spyOn(row, 'page').mockResolvedValue({ default: NotBuilt });
    const { user } = await type('webho');
    await user.keyboard('{Enter}');
    const title = await heading('Webhooks');
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(document.activeElement).toBe(title);
  });

  test('has the pages of the role only', async () => {
    await type('play', 'reader');
    expect(options()).toEqual([]);
  });

  test.each([
    ['usr', 'users'],
    ['grp', 'groups'],
    ['key', 'keys'],
    ['cli', 'clients'],
    ['nam', 'names'],
    ['prv', 'providers'],
    ['mdl', 'models'],
    ['whk', 'webhooks'],
    ['cal', 'traces'],
  ])('opens an id that starts with %s', async (prefix, list) => {
    const { user } = await type(` ${prefix}_${id} `);
    expect(options()).toHaveLength(1);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(window.location.pathname).toBe(`/console/${list}/${prefix}_${id}`));
  });

  test.each([
    'usr_123',
    `usr_${id.toUpperCase()}`,
    `usr_${id}x`,
    `usr_8${id.slice(1)}`,
    `usr_${id}/../../x`,
    '../../admin',
    '//evil.example/x',
    'https://evil.example',
    '........',
    'abc?def=1',
    'abc#defgh',
    '%2e%2e%2f%2e%2e',
    'abcdefg',
    'a-word-without-a-digit',
    'job:42.a-b_c',
    '0af7651916cd43dd8448eb211c80319c',
    'a'.repeat(65),
  ])('refuses %s', async (text) => {
    await type(text);
    expect(options()).toEqual([]);
  });

  test('offers no id that the role may not open', async () => {
    const { idTarget } = await import('./nav');
    expect(idTarget(`usr_${id}`, () => false)).toBeUndefined();
    expect(idTarget(`cal_${id}`, () => false)).toBeUndefined();
  });

  test('forgets what was typed when it closes', async () => {
    const { user } = await type(`usr_${id}`);
    await user.keyboard('{Escape}');
    await user.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('combobox')).toHaveProperty('value', '');
    expect(options()).not.toContain(`Open usr_${id}`);
  });
});

describe('the frame', () => {
  test('the member signs out, or goes to the account in the portal', async () => {
    const { user, went } = await show();
    await user.click(screen.getByRole('button', { name: /Admin$/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'My account' }));
    expect(go).toHaveBeenCalledWith('/');
    await user.click(screen.getByRole('button', { name: /Admin$/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    await waitFor(() => expect(went.join(' ')).toContain('/heimdall/logout'));
  });

  describe('the theme', () => {
    /** A computer whose theme can change while the page is open. */
    function computer(dark: boolean) {
      const told = new Set<() => void>();
      const query = {
        matches: dark,
        addEventListener: (_: string, tell: () => void) => told.add(tell),
        removeEventListener: (_: string, tell: () => void) => told.delete(tell),
      };
      const before = window.matchMedia;
      const none = { matches: false, addEventListener() {}, removeEventListener() {} };
      window.matchMedia = ((asked: string) =>
        asked.includes('color-scheme') ? query : none) as unknown as typeof window.matchMedia;
      onTestFinished(() => void (window.matchMedia = before));
      return {
        told,
        turns: (to: boolean) => {
          query.matches = to;
          act(() => told.forEach((tell) => tell()));
        },
      };
    }
    const theme = () => document.documentElement.dataset['theme'];
    const choose = async (user: UserEvent, name: string) => {
      await user.click(screen.getByRole('button', { name: /Admin$/ }));
      await user.click(await screen.findByRole('menuitemradio', { name }));
    };

    test('follows the system until somebody chooses, also while the page is open', async () => {
      const { turns, told } = computer(true);
      const { user, unmount } = await show();
      expect(theme()).toBe('dark');
      expect(window.localStorage.getItem('odin.theme')).toBeNull();
      turns(false);
      expect(theme()).toBe('light');
      await user.click(screen.getByRole('button', { name: /Admin$/ }));
      await screen.findByRole('menuitemradio', { name: 'System', checked: true });
      unmount();
      expect(told.size).toBe(0);
    });

    test('a choice is kept and stands against the system; System gives it back', async () => {
      const { turns } = computer(false);
      const { user } = await show();
      await choose(user, 'Dark');
      expect(theme()).toBe('dark');
      expect(window.localStorage.getItem('odin.theme')).toBe('dark');
      turns(true);
      turns(false);
      expect(theme()).toBe('dark');
      await choose(user, 'System');
      expect(theme()).toBe('light');
      expect(window.localStorage.getItem('odin.theme')).toBe('system');
    });

    test('a kept value that nobody could choose is as if nothing was kept', async () => {
      window.localStorage.setItem('odin.theme', 'sepia');
      computer(true);
      await show();
      expect(theme()).toBe('dark');
    });
  });

  test('the brand gives the name, the logo and the colour', async () => {
    brand = () => HttpResponse.json({ name: 'Acme', logo_url: '/l.png', color: hex });
    const view = await show('/keys');
    await screen.findByText('Acme');
    await waitFor(() => expect(document.title).toBe('Keys - Acme'));
    expect(view.container.querySelector('header img')?.getAttribute('src')).toBe('/l.png');
    expect(applyBrand).toHaveBeenCalledWith(hex);
  });

  test('without a logo the raven stands beside the name, and no letter', async () => {
    brand = () => HttpResponse.json({ name: 'Acme', logo_url: '' });
    const view = await show('/keys');
    await screen.findByText('Acme');
    expect(view.container.querySelector('header img')).toBeNull();
    expect(view.container.querySelector('header p')?.textContent).toBe('Acme');
    expect(view.container.querySelector('header p svg[aria-hidden]')).toBeTruthy();
  });

  test('a second logo, once the server gives one, is that of the dark theme', async () => {
    brand = () => HttpResponse.json({ name: 'Acme', logo_url: '/l.png', logo_dark_url: '/d.png' });
    const view = await show('/keys');
    await screen.findByText('Acme');
    const images = [...view.container.querySelectorAll('header img')];
    expect(images.map((one) => one.getAttribute('src'))).toEqual(['/l.png', '/d.png']);
  });

  test.each([
    ['missing', () => new HttpResponse(null, { status: 404 })],
    ['not an object', () => HttpResponse.json(['x'])],
    ['not JSON', () => new HttpResponse('<html>')],
    ['wrong', () => HttpResponse.json({ name: 7, logo_url: 'javascript:alert(1)', color: 'x;}' })],
    ['another host', () => HttpResponse.json({ logo_url: '//evil.example/l.png' })],
  ])('a brand answer that is %s leaves the defaults', async (_, answer) => {
    brand = answer;
    const view = await show('/keys');
    await waitFor(() => expect(asked).toContain('/odin/v1/brand'));
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(screen.getByRole('banner').textContent).toContain('Odin');
    expect(view.container.querySelector('header img')).toBeNull();
    expect(applyBrand).not.toHaveBeenCalled();
  });
});

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const times = (path: string) => asked.filter((one) => one === path).length;

function hide(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  return act(async () => {
    window.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('banners', () => {
  beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }));

  test('an upgrade with its finishing work, and its end', async () => {
    install = () =>
      HttpResponse.json({
        state: 'installed',
        upgrade: {
          to: '1.1.0',
          finishing: [
            { product: 'muninn', state: 'running', done: 3, total: 9 },
            { product: 'saga', state: 'done', done: 1, total: 1 },
          ],
        },
      });
    await show();
    await screen.findByText('An upgrade to 1.1.0 is running. muninn: finishing work, 3 of 9.');
    expect(screen.queryByText(/saga: finishing/)).toBeNull();
    install = () => HttpResponse.json({ state: 'installed' });
    await tick(30_000);
    await waitFor(() => expect(screen.queryByText(/An upgrade/)).toBeNull());
  });

  test.each([
    ['x.broken', 'critical', 'A critical alert is open: x.broken'],
    ['huginn.meter.rebuilding', 'critical', 'The usage counters are being rebuilt.'],
    ['saga.evals.budget', 'warning', 'Judges and experiments reached their spending ceiling.'],
  ])('the alert %s', async (key, severity, words) => {
    alerts = () => open([key, severity]);
    await show('/capture');
    await screen.findByText(words, { exact: false });
    expect(screen.queryAllByText(/A critical alert/)).toHaveLength(key === 'x.broken' ? 1 : 0);
    const main = screen.getByRole('navigation', { name: 'Main' });
    within(main).getByRole('link', { name: /Open alerts: 1$/ });
    const bar = screen.getByRole('navigation', { name: 'Shortcuts' });
    within(bar).getByRole('link', { name: /Open alerts: 1$/ });
  });

  test('the overview has no banner for a critical alert: it says it itself', async () => {
    alerts = () => open(['x.broken', 'critical']);
    await show('/');
    await screen.findAllByRole('link', { name: /Open alerts: 1$/ });
    expect(screen.queryByText(/A critical alert/)).toBeNull();
  });

  test('an alert that is only a warning has no banner', async () => {
    alerts = () => open(['huginn.ceiling.warn', 'warning']);
    await show();
    await screen.findAllByRole('link', { name: /Open alerts: 1$/ });
    expect(screen.queryByText(/A critical alert/)).toBeNull();
  });

  test('routes that do not exist show nothing', async () => {
    install = none;
    alerts = none;
    await show('/capture');
    await heading('Capture');
    await tick(61_000);
    expect(times('/odin/v1/alerts')).toBeGreaterThan(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/does not answer|An upgrade/)).toBeNull();
  });

  test('asks every 30 seconds, not while hidden, and at once when seen again', async () => {
    await show();
    await waitFor(() => expect(times('/odin/v1/alerts')).toBe(1));
    await tick(29_000);
    expect(times('/odin/v1/alerts')).toBe(1);
    await tick(1_500);
    expect(times('/odin/v1/alerts')).toBe(2);
    expect(times('/odin/v1/install')).toBe(2);
    await hide(true);
    await tick(120_000);
    expect(times('/odin/v1/alerts')).toBe(2);
    expect(times('/odin/v1/install')).toBe(2);
    await hide(false);
    await tick(100);
    expect(times('/odin/v1/alerts')).toBe(3);
  });

  test('a request that hangs is not followed by more', async () => {
    const never = () => new Promise<Response>(() => {});
    install = never;
    alerts = never;
    await show();
    await tick(150_000);
    expect(times('/odin/v1/alerts')).toBe(1);
    expect(times('/odin/v1/install')).toBe(1);
  });

  test.each([502, 503, 504, 0])(
    'a product that answers %s is down until it answers',
    async (status) => {
      let fine = false;
      server.use(
        http.get(at('/heimdall/v1/x'), () => {
          if (fine) return HttpResponse.json({});
          return status ? new HttpResponse(null, { status }) : HttpResponse.error();
        }),
      );
      const { user } = await show('/keys');
      const words = 'Heimdall does not answer. The rest of the console works.';
      await act(() => api('GET', '/heimdall/v1/x').catch(() => {}));
      await screen.findByText(words);
      const main = screen.getByRole('navigation', { name: 'Main' });
      await user.click(within(main).getByRole('link', { name: 'Overview' }));
      await screen.findByRole('heading', { level: 1, name: /All is well|attention|Overview/ });
      expect(screen.queryByText(/does not answer/)).toBeNull();
      await user.click(within(main).getByRole('link', { name: 'Keys and apps' }));
      await screen.findByText(words);
      fine = true;
      await act(() => api('GET', '/heimdall/v1/x'));
      expect(screen.queryByText(words)).toBeNull();
    },
  );

  test('a refusal is not a product that is down', async () => {
    server.use(http.get(at('/heimdall/v1/x'), () => new HttpResponse(null, { status: 500 })));
    await show('/capture');
    await act(() => api('GET', '/heimdall/v1/x').catch(() => {}));
    expect(screen.queryByText(/does not answer/)).toBeNull();
  });
});

describe('states', () => {
  test('a failed write is told with its code and request id', async () => {
    server.use(
      http.post(at('/odin/v1/x'), () =>
        HttpResponse.json(
          { error: { code: 'in_use', message: 'no', request_id: 'rqs_9' } },
          { status: 409 },
        ),
      ),
    );
    const { client } = await show();
    const write = client
      .getMutationCache()
      .build(client, { mutationFn: () => api('POST', '/odin/v1/x') });
    await act(() => write.execute(undefined).catch(() => {}));
    await screen.findByText('The change was not saved');
    screen.getByText(
      'This is in use and cannot be removed. Error code: in_use. Request id: rqs_9.',
    );
  });

  const query = { data: undefined, error: null, isPending: false, isFetching: false };
  const state = (more: object) =>
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/members']}>
          <PageState
            query={{ ...query, refetch: reload, ...more }}
            isEmpty={(data: string[]) => data.length === 0}
            empty={{ text: 'Keys let programs call.', action: <button>Make a key</button> }}
          >
            {(data) => <p>{data.join()}</p>}
          </PageState>
        </MemoryRouter>
      </I18nextProvider>,
    );

  test('only an error that is the silence of a product leaves its cause to the line above', async () => {
    const { ApiError } = await import('../api/client');
    const { report } = await import('../api/health');
    act(() => report('/heimdall/v1/x', false));
    const failed = (status: number, code: string) =>
      state({ error: new ApiError(status, code, 'no', 'rqs_9') });
    const refused = failed(403, 'forbidden');
    screen.getByText(/You may not do this/);
    refused.unmount();
    failed(503, 'store_unavailable');
    screen.getByText('store_unavailable');
    expect(screen.queryByText('A store does not answer.')).toBeNull();
    act(() => report('/heimdall/v1/x', true));
  });

  test('loading, empty, data', () => {
    state({ isPending: true });
    screen.getByRole('status');
    state({ data: [] });
    screen.getByText('Keys let programs call.');
    screen.getByRole('button', { name: 'Make a key' });
    state({ data: ['a'] });
    screen.getByText('a');
  });

  test('an error with its code, request id and "try again"', async () => {
    const { ApiError } = await import('../api/client');
    reload.mockClear();
    state({ error: new ApiError(500, 'internal_error', 'x', 'rqs_2') });
    screen.getByText('internal_error');
    screen.getByText('rqs_2');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

test.each(['light', 'dark'])('axe finds nothing on the shell in the %s theme', async (theme) => {
  window.localStorage.setItem('odin.theme', theme);
  alerts = () => open(['x.broken', 'critical']);
  await show('/keys');
  await heading('Keys');
  await screen.findByText('A critical alert is open: x.broken');
  expect(document.documentElement.dataset['theme']).toBe(theme);
  // jsdom computes no colours; the contrast of the tokens is tested in packages/ui.
  const result = await axe.run(document, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual(
    [],
  );
});

describe('the tabs of a place', () => {
  const current = (place: string) =>
    within(screen.getByRole('navigation', { name: place })).getByRole('link', { current: 'page' })
      .textContent;

  test('each is an address: a reload, back and forward keep it', async () => {
    // A reload is a visit that starts at the address of the tab.
    const { user } = await show('/ceilings?tab=limits');
    await heading('Rate limits');
    expect(current('Spending')).toBe('Rate limits');
    await user.click(
      within(screen.getByRole('navigation', { name: 'Spending' })).getByRole('link', {
        name: 'Usage',
      }),
    );
    await heading('Usage');
    await act(() => window.history.back());
    await heading('Rate limits');
    expect(current('Spending')).toBe('Rate limits');
    await act(() => window.history.forward());
    await heading('Usage');
  });

  test('a tab the role may not read, and a page not built yet, are not there', async () => {
    await show('/keys', 'reader');
    const tabs = screen.getByRole('navigation', { name: 'Keys and apps' });
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((one) => one.textContent),
    ).toEqual(['Keys', 'Applications', 'First call']);
    expect(screen.queryByRole('link', { name: 'Capture' })).toBeNull();
  });
});

describe('the title of a page', () => {
  test('stands before the tabs of its place', async () => {
    await show('/ceilings');
    const title = await heading('Ceilings');
    const tabs = screen.getByRole('navigation', { name: 'Spending' });
    expect(title.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('main').contains(tabs)).toBe(true);
  });
});

test('a part that waits for the network says that the computer is offline', async () => {
  const { user } = await show('/capture');
  onlineManager.setOnline(false);
  try {
    const places = within(screen.getByRole('navigation', { name: 'Main' }));
    await user.click(places.getByRole('link', { name: 'Overview' }));
    expect((await screen.findAllByText(/^This computer is offline/)).length).toBeGreaterThan(0);
  } finally {
    onlineManager.setOnline(true);
  }
});
