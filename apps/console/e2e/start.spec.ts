// The first call and the search in Chromium, by keyboard, at 320 px and wide, light, dark and from
// right to left. Names, prices and the key are invented. SHOTS names a folder for pictures.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({
  timezoneId: 'Europe/Amsterdam',
  locale: 'en-GB',
  permissions: ['clipboard-read', 'clipboard-write'],
});

const secret = `odk_made-up_${'x'.repeat(43)}`;
const long = 'aufbewahrungsfristenueberschreitungsbenachrichtigung-en-nog-langer';
const model = (id: string, slug: string) => ({
  id,
  slug,
  doors: ['openai_chat'],
  context_tokens: 100_000,
  output_tokens: 8000,
  policy: 'priority',
  retries: 1,
  weights_version: 1,
  enabled: true,
  version: 1,
});
const route = (n: number) => ({
  id: `rte_${n}`,
  model_id: `mdl_${n}`,
  provider_id: `prv_${n}`,
  upstream_model: 'up',
  priority: n,
  weight: 1,
  enabled: true,
  version: 1,
});
const price = (n: number, unit: string, credits: number) => ({
  id: `prc_${n}${unit}`,
  provider_id: `prv_${n}`,
  upstream_model: 'up',
  unit,
  credits,
  per: 1_000_000,
  tier_from: 0,
  valid_from: '2026-01-01T00:00:00Z',
});
const name = (id: string, says: string, models: string[]) => ({
  id,
  name: says,
  policy: 'priority',
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 0,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 1,
  models: models.map((one, at) => ({ model: one, priority: at, weight: 1 })),
});
const provider = (n: number, says: string) => ({
  id: `prv_${n}`,
  driver: 'made-up',
  name: says,
  base_url: 'https://provider.example',
  has_secret: true,
  options: {},
  enabled: true,
  version: 1,
});
const names = [name('nam_1', 'support-reply', ['mdl_1', 'mdl_2']), name('nam_2', long, ['mdl_2'])];

interface Fake {
  made: number;
  sent: number;
  /** The calls fail at once. */
  fails: boolean;
  /** The meter has the calls. */
  metered: boolean;
  asked: string[];
}

async function open(page: Page, path: string, look = 'light', width = 1440, role = 'developer') {
  await page.emulateMedia({
    colorScheme: look === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  await page.setViewportSize({ width, height: 900 });
  if (look === 'rtl') {
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () => (document.documentElement.dir = 'rtl')),
    );
  }
  await signIn(page, console_.origin, role, {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/heimdall/v1/members': { members: [], next_cursor: null },
    '/heimdall/v1/users/usr_1': { id: 'usr_1', display_name: 'Ada Voorbeeld', email: 'ada@a.test' },
    '/heimdall/v1/groups': { groups: [{ id: 'grp_1', name: 'Support' }] },
    '/heimdall/v1/clients': { clients: [{ id: 'cli_1', name: 'Support desk' }] },
    '/huginn/v1/models': {
      object: 'list',
      data: names.map((one) => ({ id: one.name, object: 'model', created: 1, owned_by: 'odin' })),
    },
    '/huginn/v1/admin/names': { names },
    '/huginn/v1/admin/models': { models: [model('mdl_1', 'small-1'), model('mdl_2', 'large-2')] },
    '/huginn/v1/admin/routes': { routes: [route(1), route(2)] },
    '/huginn/v1/admin/providers': { providers: [provider(1, 'Noord'), provider(2, 'Support Süd')] },
    '/huginn/v1/admin/prices': {
      prices: [1, 2].flatMap((n) => [
        price(n, 'input_token', n * 500_000),
        price(n, 'output_token', n * 4_000_000),
      ]),
    },
    '/huginn/v1/admin/rules': { rules: [] },
    '/huginn/v1/admin/guards': { guards: [] },
  });
  const fake: Fake = { made: 0, sent: 0, fails: false, metered: true, asked: [] };
  page.on('request', (request) => {
    if (request.url().startsWith(console_.origin)) {
      fake.asked.push(`${request.url()} ${request.postData() ?? ''}`);
    }
  });
  const key = {
    id: 'key_1',
    name: 'First call',
    hint: 'odk_...xxxx',
    owner_user: null,
    scopes: ['huginn.call'],
    expires_at: '2099-01-23T22:59:59Z',
    created_by: 'usr_1',
    created_at: '2026-12-01T00:00:00Z',
    revoked_at: null,
    last_used_on: null,
  };
  await page.route('**/heimdall/v1/users?*', (one) => {
    const q = new URL(one.request().url()).searchParams.get('q');
    const person = { id: 'usr_9', display_name: 'Support van der Berg', email: 'berg@a.test' };
    return one.fulfill({ json: { users: q === 'support' ? [person] : [], next_cursor: null } });
  });
  await page.route('**/heimdall/v1/keys?*', (one) =>
    one.fulfill({ json: { keys: fake.made ? [key] : [], next_cursor: null } }),
  );
  await page.route('**/heimdall/v1/keys', (one) => {
    fake.made += 1;
    return one.fulfill({ status: 201, json: { ...key, secret } });
  });
  await page.route('**/huginn/v1/usage/calls?*', (one) =>
    one.fulfill({
      json: {
        rows: fake.sent && fake.metered ? [{ call: 'cal_7', status: 'ok' }] : [],
        next_cursor: null,
      },
    }),
  );
  await page.route('**/huginn/v1/chat/completions', (one) => {
    fake.sent += 1;
    if (fake.fails) {
      return one.fulfill({
        status: 502,
        json: { error: { code: 'upstream_error', message: 'x' } },
      });
    }
    return one.fulfill({
      headers: { 'odin-call-id': 'cal_7' },
      json: { choices: [{ message: { content: 'Hallo, <b>fijn</b> dat je er bent.' } }] },
    });
  });
  await page.route('**/saga/v1/traces/cal_7?*', (one) =>
    one.fulfill({ json: { trace: {}, spans: [], scores: [], content: false } }),
  );
  await page.goto(`${console_.origin}/console${path}`);
  return fake;
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const whole = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

/** Tab goes on until the control has the focus, and its line is seen. */
async function reach(page: Page, role: 'button' | 'link', name: string | RegExp) {
  const one = page.getByRole('main').getByRole(role, { name });
  for (let n = 0; n < 60; n += 1) {
    if (await one.evaluate((el) => el === document.activeElement)) {
      expect(await one.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
      return one;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`not reached by Tab: ${String(name)}`);
}
/** The focus is at a control or a heading of the page, not lost at its start. */
const kept = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const at = document.activeElement;
        return at !== null && at !== document.body && at.closest('main') !== null;
      }),
    )
    .toBe(true);

async function sound(page: Page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => {
    const run = (
      window as unknown as { axe: { run: () => Promise<{ violations: { id: string }[] }> } }
    ).axe;
    return (await run.run()).violations.map((one) => one.id);
  });
  expect(found).toEqual([]);
}

for (const width of [320, 1440]) {
  for (const look of ['light', 'dark', 'rtl']) {
    test(`the first call by keyboard, ${look}, ${width} px`, async ({ page }) => {
      const fake = await open(page, '/start', look, width);
      const main = page.getByRole('main');
      await main.getByRole('button', { name: /^Send the call/ }).waitFor();
      await whole(page);
      await sound(page);
      await shot(page, `start-${look}-${width}`);

      await reach(page, 'button', 'Make a key');
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await whole(page);
      await sound(page);
      await shot(page, `key-${look}-${width}`);
      // The shortcut does not lead away from a key that is shown once.
      await page.keyboard.press('ControlOrMeta+k');
      await expect(page.getByRole('combobox', { name: 'Search or go to' })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Copy the key' }).focus();
      await page.keyboard.press('Enter');
      await dialog.getByText('The key is copied.').waitFor();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(secret);
      await dialog.getByRole('button', { name: 'I have saved it' }).focus();
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await main.getByText('Your key').waitFor();
      await kept(page);

      await reach(page, 'button', /^Send the call/);
      await page.keyboard.press('Enter');
      await main.getByText('Hallo, <b>fijn</b> dat je er bent.').waitFor();
      await main.getByRole('link', { name: 'Open the trace' }).waitFor();
      await kept(page);
      await whole(page);
      await sound(page);
      await shot(page, `done-${look}-${width}`);
      expect([fake.made, fake.sent]).toEqual([1, 1]);

      // A reload finds all of it done, by the servers alone, and the key nowhere.
      await page.reload();
      await main.getByRole('link', { name: 'Open the trace' }).waitFor();
      await expect(main.getByText('Done')).toHaveCount(3);
      expect([fake.made, fake.sent]).toEqual([1, 1]);
      expect(await page.content()).not.toContain(secret);
      expect(fake.asked.join()).not.toContain(secret);
      const stored = await page.evaluate(() =>
        JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, location.href]),
      );
      expect(stored).not.toContain(secret);
    });

    test(`the search by keyboard, ${look}, ${width} px`, async ({ page }) => {
      await open(page, '/start', look, width);
      const main = page.getByRole('main');
      await main.getByRole('button', { name: 'Make a key' }).focus();
      await page.keyboard.press('ControlOrMeta+k');
      const field = page.getByRole('combobox', { name: 'Search or go to' });
      await expect(field).toBeFocused();
      await page.keyboard.type('support');
      await page.getByText('Support van der Berg').waitFor();
      await page.getByRole('option', { name: /Support desk/ }).waitFor();
      await whole(page);
      await sound(page);
      await shot(page, `search-${look}-${width}`);
      // The chosen place is seen in the list as the keys move it.
      await page.keyboard.press('End');
      await expect(page.locator('[cmdk-item][data-selected="true"]')).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(field).toHaveCount(0);
      await expect(main.getByRole('button', { name: 'Make a key' })).toBeFocused();

      await page.keyboard.press('ControlOrMeta+k');
      await page.keyboard.type('aufbewahrung');
      await page.getByRole('option', { name: new RegExp(long) }).waitFor();
      await whole(page);
      // The kind stands on one line, however long the name is.
      const kind = page.getByRole('option').locator('bdi').last();
      await expect(kind).toHaveText('Name');
      expect(await kind.evaluate((el) => el.clientHeight)).toBeLessThan(30);
      await shot(page, `search-long-${look}-${width}`);
      await page.keyboard.press('Escape');

      await page.keyboard.press('ControlOrMeta+k');
      await page.keyboard.type('nergens');
      await page.getByText('Nothing found').waitFor();
      await shot(page, `search-none-${look}-${width}`);
    });
  }
}

test('an action opens its form, and the focus comes back to the heading', async ({ page }) => {
  await open(page, '/start');
  await page.getByRole('main').getByRole('button', { name: 'Make a key' }).waitFor();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('make a key');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Make a key' });
  await dialog.waitFor();
  await expect(page).toHaveURL(/\/console\/keys$/);
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/\/console\/start$/);
});

test('a reader sees who can make a key, and can call', async ({ page }) => {
  await open(page, '/start', 'light', 1440, 'reader');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: /^Send the call/ }).waitFor();
  await main.getByText(/role Developer or higher/).waitFor();
  await expect(main.getByRole('button', { name: 'Make a key' })).toHaveCount(0);
  await shot(page, 'reader-light-1440');
});

// The browser's language gives the words and the form of dates, and must break nothing.
for (const [locale, trace] of [
  ['en-GB', 'Open the trace'],
  ['de-DE', 'Den Trace öffnen'],
  ['nl-NL', 'De trace openen'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test('shows the steps at 320 px', async ({ page }) => {
      const fake = await open(page, '/start', 'light', 320);
      fake.made = 1;
      fake.sent = 1;
      await page.reload();
      const main = page.getByRole('main');
      await main.getByRole('link', { name: trace }).waitFor();
      await whole(page);
      await sound(page);
      await shot(page, `language-${locale}-320`);
    });
  });
}

test('a held key is one call, and one key: each more needs a press of its own', async ({
  page,
}) => {
  const fake = await open(page, '/start');
  fake.fails = true;
  fake.metered = false;
  const main = page.getByRole('main');
  const send = main.getByRole('button', { name: /^Send the call/ });
  await send.focus();
  for (let n = 1; n <= 8; n += 1) {
    // Each "down" after the first is a repeat, as of a key that is held.
    await page.keyboard.down('Enter');
    await main.getByRole('alert').waitFor();
    await expect(send).not.toHaveAttribute('aria-busy', 'true');
  }
  await page.keyboard.up('Enter');
  await expect(send).toBeFocused();
  expect(fake.sent).toBe(1);
  await page.keyboard.press('Enter');
  await expect.poll(() => fake.sent).toBe(2);
  await expect(send).not.toHaveAttribute('aria-busy', 'true');
  // The space bar presses when it is let go.
  for (let n = 1; n <= 5; n += 1) await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect.poll(() => fake.sent).toBe(3);

  let asked = 0;
  await page.route('**/heimdall/v1/keys', (one) => {
    asked += 1;
    return one.fulfill({ status: 500, json: { error: { code: 'internal', message: 'x' } } });
  });
  const make = main.getByRole('button', { name: /^Make a key/ });
  await make.focus();
  for (let n = 1; n <= 5; n += 1) {
    await page.keyboard.down('Enter');
    await main
      .getByRole('region', { name: /Make a key/ })
      .getByRole('alert')
      .waitFor();
    await expect(make).not.toHaveAttribute('aria-busy', 'true');
  }
  await page.keyboard.up('Enter');
  expect(asked).toBe(1);
});

for (const [look, width] of [
  ['light', 320],
  ['dark', 1440],
  ['rtl', 320],
] as const) {
  test(`a reload before the meter has the call says that one was sent, ${look}, ${width} px`, async ({
    page,
  }) => {
    const fake = await open(page, '/start', look, width);
    fake.metered = false;
    fake.made = 1;
    await page.reload();
    const main = page.getByRole('main');
    await main.getByRole('button', { name: /^Send the call/ }).click();
    await main.getByText('Hallo, <b>fijn</b> dat je er bent.').waitFor();
    await page.reload();
    await main.getByText(/A call was sent from this tab at/).waitFor();
    await expect(main.locator('[aria-current="step"]')).toContainText('Call a name');
    await whole(page);
    await sound(page);
    await shot(page, `sent-${look}-${width}`);
    expect(fake.sent).toBe(1);
    fake.metered = true;
    await page.reload();
    await main.getByRole('link', { name: 'Open the trace' }).waitFor();
    await expect(main.getByText(/A call was sent from this tab at/)).toHaveCount(0);
  });
}

test('a key of a provider that is pasted into the search stays in the browser', async ({
  page,
}) => {
  const fake = await open(page, '/start');
  await page.getByRole('main').getByRole('button', { name: 'Make a key' }).waitFor();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.insertText('AIza' + 'SyMadeUp0123456789abcdefghijklmnop');
  await page.getByText('Nothing found').waitFor();
  await expect(page.getByRole('option')).toHaveCount(0);
  expect(fake.asked.join()).not.toContain('AIza');
});
