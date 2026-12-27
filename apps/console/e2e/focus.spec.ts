// A control that disappears when it is used does not drop the focus: each is used by keyboard in
// Chromium. The answers are made up.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({ timezoneId: 'Europe/Berlin', locale: 'en-GB' });

const trace = (id: string) => ({
  trace: id.repeat(32),
  first_at: '2026-12-01T10:00:00Z',
  last_at: '2026-12-01T10:00:01Z',
  root_name: `name of ${id}`,
  root_kind: 'agent',
  user: 'usr_1',
  session: 'ses_1',
  spans: 2,
  calls: 1,
  errors: 0,
  ms: 12,
  input_token: 1,
  output_token: 2,
  credits: 100,
  names: [],
  models: [],
  tags: {},
  scores: [],
  call: null,
});
const alert = (id: string, state: string) => ({
  id,
  key: 'made.up',
  product: 'odin',
  severity: 'warning',
  state,
  first_at: '2026-12-01T10:00:00Z',
  last_at: '2026-12-01T10:00:00Z',
  count: 1,
  data: {},
  acknowledged_by: null,
});

async function open(page: Page, path: string, more: Record<string, unknown> = {}) {
  await signIn(page, console_.origin, 'owner', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/huginn/v1/usage': { rows: [], totals: { calls: 0, credits: 0 }, behind_seconds: 0 },
    '/huginn/v1/admin/health': { routes: [] },
    '/huginn/v1/admin/providers': { providers: [], next_cursor: null },
    '/huginn/v1/admin/models': { models: [], next_cursor: null },
    '/heimdall/v1/members': { members: [], next_cursor: null },
    '/saga/v1/traces': { traces: [], next_cursor: null },
    '/saga/v1/views': { views: [], next_cursor: null },
    '/saga/v1/trace-counts': { all: 0, failed: 0, refused: 0, slow: 0 },
    ...more,
  });
  await page.goto(`${console_.origin}/console${path}`);
}
const said = (page: Page, text: string) =>
  expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(1);
const focus = (page: Page) =>
  page.evaluate(() => {
    const one = document.activeElement!;
    return one === document.body ? 'body' : one.closest('main') ? 'main' : 'elsewhere';
  });

for (const path of ['/traces', '/live']) {
  test(`${path}: the marks of the filters`, async ({ page }) => {
    await open(page, `${path}?user=usr_1&model=a&model=b`);
    const mark = (words: string) =>
      page.getByRole('button', { name: `Remove the filter ${words}` });
    await mark('Models: a').focus();
    await page.keyboard.press('Enter');
    await expect(mark('Models: a')).toHaveCount(0);
    await expect(mark('Models: b')).toBeFocused();
    await said(page, 'Removed the filter Models: a');
    // The last of the line: the one before it.
    await page.keyboard.press('Enter');
    await expect(mark('User id: usr_1')).toBeFocused();
    await said(page, 'Removed the filter Models: b');
    await page.keyboard.press('Space');
    await expect(page.getByRole('searchbox', { name: /^Name of a call/ })).toBeFocused();
    await said(page, 'Removed the filter User id: usr_1');
    await page.keyboard.press('Shift+Tab');
    expect(await focus(page)).toBe('main');
  });
}

for (const path of ['/traces', '/live']) {
  test(`${path}: the only mark`, async ({ page }) => {
    await open(page, `${path}?user=usr_1`);
    await page.getByRole('button', { name: 'Remove the filter User id: usr_1' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('searchbox', { name: /^Name of a call/ })).toBeFocused();
  });
}

for (const [path, name] of [
  ['/traces?user=usr_1', 'Clear filters'],
  ['/live?user=usr_1', 'Clear filters'],
  ['/usage?model=demo', 'Clear filters'],
  ['/health?state=open', 'Clear'],
] as const) {
  test(`${path}: the button that clears the filters`, async ({ page }) => {
    await open(page, path);
    // On these two the filters are opened first; on the usage page the chips stay, so they take the focus.
    if (path.includes('user=')) {
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
    }
    const clear = page.getByRole('button', { name, exact: true });
    await clear.focus();
    await page.keyboard.press('Enter');
    await expect(clear).toHaveCount(0);
    const bar = page.getByRole('group', { name: 'Filters' });
    const first = path.startsWith('/usage') ? 'button' : 'input, [role="combobox"]';
    await expect(bar.locator(first).first()).toBeFocused();
    await said(page, 'Filters cleared');
  });
}

test('the search of words: loading the last page, and going back to the list', async ({ page }) => {
  await open(page, '/traces');
  await page.route('**/saga/v1/search', (route) => {
    const next = route.request().postDataJSON() as { cursor?: string };
    const id = next.cursor ? 'b' : 'a';
    return route.fulfill({
      json: {
        traces: [{ trace: id.repeat(32), hits: [{ side: 'input', snippet: `words ${id}` }] }],
        next_cursor: next.cursor ? null : 'more',
      },
    });
  });
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Words in questions and answers' }).fill('words');
  await page.keyboard.press('Enter');
  const more = page.getByRole('button', { name: 'Load more' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('words b')).toBeVisible();
  await expect(more).toHaveCount(0);
  await expect.poll(() => focus(page)).toBe('main');
  const back = page.getByRole('button', { name: 'Back to the list' });
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(back).toHaveCount(0);
  await expect.poll(() => focus(page)).toBe('main');
});

test('a table: loading the last page', async ({ page }) => {
  await open(page, '/traces');
  await page.route('**/saga/v1/traces?*', (route) => {
    const last = new URL(route.request().url()).searchParams.has('cursor');
    return route.fulfill({
      json: { traces: [trace(last ? 'b' : 'a')], next_cursor: last ? null : 'more' },
    });
  });
  await page.reload();
  const more = page.getByRole('button', { name: 'Load more' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('name of b')).toBeVisible();
  await expect(more).toHaveCount(0);
  await expect.poll(() => focus(page)).toBe('main');
});

test('an alert that is acknowledged: the next one', async ({ page }) => {
  await open(page, '/alerts');
  let done = false;
  await page.route('**/odin/v1/alerts**', (route) => {
    if (route.request().method() === 'POST') {
      done = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: {
        alerts: [alert('alt_1', done ? 'acknowledged' : 'open'), alert('alt_2', 'open')],
        next_cursor: null,
      },
    });
  });
  await page.reload();
  const buttons = page.getByRole('main').getByRole('button', { name: /^Acknowledge/ });
  await expect(buttons).toHaveCount(2);
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  await expect(buttons).toHaveCount(1);
  await expect(buttons).toBeFocused();
});

test('an error that goes when trying again helps', async ({ page }) => {
  await open(page, '/usage');
  let broken = true;
  await page.route('**/huginn/v1/usage?*', (route) =>
    broken ? route.fulfill({ status: 400, json: { error: { code: 'x' } } }) : route.fallback(),
  );
  await page.reload();
  const again = page.getByRole('main').getByRole('button', { name: /try again/i });
  await again.focus();
  broken = false;
  await page.keyboard.press('Enter');
  await expect(again).toHaveCount(0);
  await expect.poll(() => focus(page)).toBe('main');
});
