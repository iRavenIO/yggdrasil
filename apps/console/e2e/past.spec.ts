// A guard and a rule tried on past calls in Chromium, by keyboard, at 320 px and wide, light, dark and
// from right to left. Every call is invented. SHOTS names a folder for pictures.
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
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'nl-NL' });

const guard = {
  id: 'grd_1',
  title: 'Klantnummers en adressen',
  position: 10,
  kind: 'pattern',
  stage: 'output',
  action: 'mask',
  config: {
    detectors: [{ detector: 'email' }, { detector: 'regex', patterns: ['KL-[0-9]{6}'] }],
  },
  stream_mode: 'chunk',
  names: [],
  on_error: 'refuse',
  enabled: true,
  version: 2,
};
const rule = {
  id: 'rul_1',
  title: 'Support goedkoop',
  position: 10,
  when: [{ field: 'name', op: 'eq', value: 'support-reply' }],
  then: { use_policy: 'cheapest' },
  enabled: true,
  version: 4,
};
const calls = Array.from({ length: 41 }, (_, n) => ({
  trace: `trc_01JFX${String(n).padStart(4, '0')}`,
  call: `cal_01JFX${String(n).padStart(4, '0')}`,
  at: new Date(Date.parse('2026-12-22T21:40:00Z') - n * 1_260_000).toISOString(),
  effect: n % 9 === 4 ? 'refuse' : 'mask',
  detector: n % 3 ? 'email' : 'regex',
  ...(n % 9 === 4 && { reason: 'not_maskable' }),
}));
const whole = {
  from: '2026-12-21T10:00:00Z',
  to: '2026-12-23T10:00:00Z',
  in_range: 84,
  not_reached: 0,
  looked: 71,
  tried: 118,
  stopped: null,
  would: { refuse: 0, mask: 0, flag: 0, change: 0 },
  already_masked: 0,
  not_applied: 0,
  not_tried: {},
  traces_not_read: {},
  calls: [] as unknown[],
  touched: { users: 0, ids: [] as string[], without_user: 0 },
};
const inPart = {
  ...whole,
  in_range: 2412,
  not_reached: 2290,
  looked: 100,
  tried: 236,
  would: { refuse: 5, mask: 36, flag: 0, change: 0 },
  already_masked: 12,
  not_applied: 4,
  not_tried: { not_kept: 31, cut: 2, no_answer: 9 },
  traces_not_read: { too_large: 1 },
  calls,
  touched: {
    users: 17,
    ids: Array.from({ length: 17 }, (_, n) => `usr_01jfx${String(n).padStart(4, '0')}`),
    without_user: 3,
  },
};
const nothing = { ...whole, tried: 0, not_tried: { not_kept: 118 } };

async function open(page: Page, path: string, look = 'light', width = 1440) {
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
  await signIn(page, console_.origin, 'admin', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/heimdall/v1/groups': { groups: [] },
    '/huginn/v1/admin/names': { names: [] },
    '/huginn/v1/admin/guards': { guards: [guard] },
    '/huginn/v1/admin/rules': { rules: [rule] },
    '/huginn/v1/usage': { rows: [], totals: {}, behind_seconds: 0 },
  });
  const fake = {
    tries: 0,
    status: 200,
    answer: inPart as object,
    /** Lets the waiting try go on. */
    release: () => {},
    wait: false,
  };
  await page.route('**/try-past', async (one) => {
    fake.tries += 1;
    if (fake.wait) await new Promise<void>((done) => (fake.release = done));
    await one.fulfill({ status: fake.status, json: fake.answer });
  });
  await page.goto(`${console_.origin}/console${path}`);
  const past = page.getByRole('region', { name: 'On past calls' });
  await past.waitFor();
  return { fake, past };
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
};
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

/** Looks at the whole page. A finding names its elements. */
async function sound(page: Page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => {
    type Violation = { id: string; nodes: { target: unknown[]; html: string }[] };
    type Axe = { run: () => Promise<{ violations: Violation[] }> };
    const { violations } = await (window as unknown as { axe: Axe }).axe.run();
    return violations.flatMap((one) =>
      one.nodes.map((node) => `${one.id}: ${node.target.join(' ')}: ${node.html}`),
    );
  });
  expect(found).toEqual([]);
}

/** Tab goes on until the button has the focus, and its line is seen. */
async function reach(page: Page, name: string) {
  const one = page.getByRole('main').getByRole('button', { name });
  for (let n = 0; n < 80; n += 1) {
    if (await one.evaluate((el) => el === document.activeElement)) {
      expect(await one.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
      return one;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`not reached by Tab: ${name}`);
}

for (const width of [320, 1440]) {
  for (const look of ['light', 'dark', 'rtl']) {
    test(`a guard on past calls by keyboard, ${look}, ${width} px`, async ({ page }) => {
      const { fake, past } = await open(page, '/guards/grd_1/edit', look, width);
      await fits(page);
      await sound(page);
      await shot(page, `past-before-${look}-${width}`);

      fake.wait = true;
      const button = await reach(page, 'Try the guard on past calls');
      // Held down: the browser repeats the key.
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      const status = past.getByRole('status');
      await expect(status).toContainText('Trying');
      // Nothing moves for somebody who asked for that.
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      await expect.poll(() => fake.tries).toBe(1);
      fake.release();
      await expect(status).toContainText('41');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      expect(fake.tries).toBe(1);
      await expect(button).toBeFocused();
      await fits(page);
      await sound(page);
      // Every column of the list is in sight.
      const table = past.getByRole('table');
      expect(
        await table.evaluate((el) => el.scrollWidth - el.parentElement!.clientWidth),
      ).toBeLessThanOrEqual(0);
      await shot(page, `past-part-${look}-${width}`);

      // The users come first: ten of them, and a button for the others.
      const users = past.getByRole('list', { name: 'Users it would have touched' });
      await page.keyboard.press('Tab');
      await expect(users.getByRole('link').first()).toBeFocused();
      await reach(page, 'Show all 17');
      await page.keyboard.press('Enter');
      await expect(users.getByRole('link').nth(10)).toBeFocused();
      await expect(users.getByRole('link')).toHaveCount(17);
      await fits(page);
      await sound(page);
      // From the last of them the table is reached, and its first link after it.
      await users.getByRole('link').last().focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(table.getByRole('link').first()).toBeFocused();
    });
  }
}

for (const width of [320, 1440]) {
  test(`the other answers, ${width} px`, async ({ page }) => {
    const { fake, past } = await open(page, '/guards/grd_1/edit', 'light', width);
    const status = past.getByRole('status');
    const button = past.getByRole('button', { name: 'Try the guard on past calls' });

    fake.answer = whole;
    await button.click();
    await expect(status).toContainText('all 118 recorded calls');
    await shot(page, `past-none-${width}`);

    fake.answer = nothing;
    await button.click();
    await expect(status).toContainText('Nothing was tried');
    await fits(page);
    await sound(page);
    await shot(page, `past-nothing-${width}`);

    await page.getByRole('checkbox', { name: 'IBAN' }).click();
    await expect(past).toContainText('the earlier state');
    await sound(page);
    await shot(page, `past-old-${width}`);

    fake.status = 403;
    fake.answer = { error: { code: 'forbidden', message: 'no', request_id: 'rqs_01JFX' } };
    await button.click();
    await expect(past.getByRole('alert')).toContainText('no call is recorded');
    await fits(page);
    await sound(page);
    await shot(page, `past-403-${width}`);

    fake.status = 429;
    fake.answer = {
      error: {
        code: 'rate_limited',
        message: 'no',
        request_id: 'rqs_01JFX',
        details: { retry_after: 20 },
      },
    };
    await button.click();
    await expect(past.getByRole('alert')).toContainText('Try again after');
    await shot(page, `past-429-${width}`);
    expect(fake.tries).toBe(4);
  });
}

test('a rule on past calls; the trace opens in a new tab and the draft stays', async ({ page }) => {
  const { fake, past } = await open(page, '/rules/rul_1');
  fake.answer = {
    ...whole,
    would: { refuse: 0, mask: 0, flag: 0, change: 1 },
    calls: [{ trace: 'trc_01JFX0001', call: 'cal_1', at: whole.from, effect: 'change' }],
  };
  await page.getByRole('switch').click();
  await past.getByRole('button', { name: 'Try the rule on past calls' }).click();
  await expect(past.getByRole('status')).toContainText('1 of the 118');
  await fits(page);
  await sound(page);
  await shot(page, 'past-rule-1440');
  const asked: string[] = [];
  page.context().on('request', (request) => asked.push(request.url()));
  const popup = page.waitForEvent('popup');
  await past.getByRole('table').getByRole('link').click();
  await popup;
  await expect
    .poll(() => asked.some((url) => url.endsWith('/console/traces/trc_01JFX0001')))
    .toBe(true);
  expect(page.url()).toBe(`${console_.origin}/console/rules/rul_1`);
  await expect(page.getByRole('region', { name: 'Not saved' })).toBeVisible();
  await expect(past.getByRole('status')).toContainText('1 of the 118');
});
