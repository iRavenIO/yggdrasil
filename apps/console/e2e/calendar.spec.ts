// The calendar in Chromium on usage and in the form of a key, at 320 px and wide, light, dark and from
// right to left: by keyboard, nothing cut off, nothing that moves the page. The dates are invented.
// SHOTS names a folder for pictures.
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
test.use({ timezoneId: 'Europe/Berlin', locale: 'en-GB' });

async function open(page: Page, path: string, look = 'light', width = 1440, height = 900) {
  await page.clock.setFixedTime(new Date('2026-10-28T10:20:00Z'));
  await page.emulateMedia({
    colorScheme: look === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  await page.setViewportSize({ width, height });
  if (look === 'rtl') {
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () => (document.documentElement.dir = 'rtl')),
    );
  }
  await signIn(page, console_.origin, 'owner', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/huginn/v1/usage': { rows: [], totals: { calls: 0, credits: 0 }, behind_seconds: 0 },
    '/heimdall/v1/keys': { keys: [], next_cursor: null },
    '/heimdall/v1/members': { members: [], next_cursor: null },
    '/saga/v1/traces': { traces: [], next_cursor: null },
    '/saga/v1/views': { views: [], next_cursor: null },
    '/saga/v1/trace-counts': { all: 0, failed: 0, refused: 0, slow: 0 },
  });
  await page.goto(`${console_.origin}/console${path}`);
  // On the usage page the days stand behind the first chip of the row.
  if (path.startsWith('/usage'))
    await page.getByRole('button', { name: /^(Days|Tage|Dagen): / }).click();
}

const usage = '/usage?from=2026-10-19&to=2026-10-25';
const focusedDay = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest('[data-day]')?.getAttribute('data-day'));
const shot = async (page: Page, name: string) => {
  const folder = process.env['SHOTS'];
  if (folder) await page.screenshot({ path: `${folder}/${name}.png` });
};
/** Where the page stands: the places of what is on it, without the panel. */
const places = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main *')].map((one) => {
      const { x, y, width, height } = one.getBoundingClientRect();
      return [x, y, width, height].map(Math.round).join(' ');
    }),
  );
const inside = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector('[role="grid"]')!.closest('[role="dialog"]')!;
    const box = panel.getBoundingClientRect();
    return (
      box.left >= 0 &&
      box.right <= window.innerWidth &&
      box.top >= 0 &&
      box.bottom <= window.innerHeight &&
      panel.scrollWidth <= panel.clientWidth &&
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
  });
/** The focused element is seen whole within the panel, with the line of the focus. */
const seen = (page: Page) =>
  page.evaluate(() => {
    const one = document.activeElement!;
    const box = one.getBoundingClientRect();
    const panel = one.closest('[role="dialog"]')!.getBoundingClientRect();
    return (
      box.top >= panel.top - 1 &&
      box.bottom <= panel.bottom + 1 &&
      getComputedStyle(one).outlineStyle !== 'none'
    );
  });

for (const width of [320, 1440]) {
  for (const look of ['light', 'dark', 'rtl']) {
    test(`a range at ${width} px, ${look}`, async ({ page }) => {
      await open(page, usage, look, width);
      const start = page.getByRole('textbox', { name: 'Days Start' });
      const end = page.getByRole('textbox', { name: 'Days End' });
      const button = page.getByRole('button', { name: 'Calendar Days' });
      await expect(start).toHaveValue('19 Oct 2026');
      await expect(end).toHaveValue('25 Oct 2026');
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      for (const box of [start, end]) {
        expect(await box.evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);
      }
      await button.focus();
      const before = await places(page);
      await page.keyboard.press('Enter');
      await expect(page.getByRole('grid', { name: 'October 2026' })).toBeVisible();
      await expect.poll(() => focusedDay(page)).toBe('2026-10-19');
      await expect.poll(() => inside(page)).toBe(true);
      expect(await places(page)).toEqual(before);
      expect(await seen(page)).toBe(true);
      expect(
        await page.evaluate(
          () => document.getAnimations().filter((one) => one.playState === 'running').length,
        ),
      ).toBe(0);
      await shot(page, `range-${look}-${width}`);

      await page.evaluate(axe);
      const faults = await page.evaluate(async () => {
        const { axe } = window as unknown as { axe: typeof import('axe-core') };
        const found = await axe.run('[role="dialog"]');
        return found.violations.map((one) => `${one.id} ${one.nodes[0]?.html}`);
      });
      expect(faults).toEqual([]);

      // The arrow to where the next day stands.
      const next = look === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      const height = () =>
        page
          .locator('[role="dialog"]')
          .last()
          .evaluate((one) => one.getBoundingClientRect().height);
      await page.keyboard.press('Enter');
      const high = await height();
      await page.keyboard.press(next);
      await page.keyboard.press(next);
      expect(await focusedDay(page)).toBe('2026-10-21');
      await page.keyboard.press('PageUp');
      await expect(page.getByRole('grid', { name: 'September 2026' })).toBeVisible();
      expect(await height()).toBe(high);
      expect(await seen(page)).toBe(true);
      await shot(page, `range-end-${look}-${width}`);
      await page.keyboard.press('Enter');
      await expect(page.getByRole('grid')).toHaveCount(0);
      await expect(button).toBeFocused();
      await expect(page).toHaveURL(/from=2026-09-21&to=2026-10-19/);
      await expect(start).toHaveValue('21 Sept 2026');
      expect(await start.evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);

      await start.fill('30 Feb 2026');
      await start.press('Enter');
      await expect(page.getByRole('alert')).toContainText('There is no such day');
      await shot(page, `wrong-${look}-${width}`);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('grid')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('grid')).toHaveCount(0);
      await expect(button).toBeFocused();
    });

    test(`a day in a form at ${width} px, ${look}`, async ({ page }) => {
      await open(page, '/keys', look, width);
      await page.getByRole('button', { name: 'Make a key' }).first().click();
      const button = page.getByRole('button', { name: 'Calendar Expires on (optional)' });
      await button.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => focusedDay(page)).toBe('2026-10-28');
      await expect.poll(() => inside(page)).toBe(true);
      expect(await seen(page)).toBe(true);
      await shot(page, `day-${look}-${width}`);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('grid')).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: 'Make a key' })).toBeVisible();
      await expect(button).toBeFocused();
      // By pointer, above the dialog.
      await button.click();
      await page.getByRole('button', { name: 'Saturday, 31 October 2026' }).click();
      await expect(page.getByRole('textbox', { name: 'Expires on (optional)' })).toHaveValue(
        '31 Oct 2026',
      );
    });
  }
}

test('on a low screen the day that has the focus is seen', async ({ page }) => {
  await open(page, usage, 'light', 320, 480);
  const button = page.getByRole('button', { name: 'Calendar Days' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focusedDay(page)).toBe('2026-10-19');
  await expect.poll(() => inside(page)).toBe(true);
  await expect.poll(() => seen(page)).toBe(true);
  await page.keyboard.press('ArrowDown');
  expect(await seen(page)).toBe(true);
  await shot(page, 'low-320');
});

test('a page past the last day goes to it, and to a closed month is refused in words', async ({
  page,
}) => {
  await open(page, '/usage?from=2026-09-30&to=2026-09-30');
  await page.getByRole('button', { name: 'Calendar Days' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focusedDay(page)).toBe('2026-09-30');
  await page.keyboard.press('PageDown');
  await expect.poll(() => focusedDay(page)).toBe('2026-10-28');
  await page.keyboard.press('PageDown');
  await expect(page.getByText('No day can be chosen in November 2026.')).toHaveCount(1);
  expect(await focusedDay(page)).toBe('2026-10-28');
});

for (const [locale, first, month, value, days, start, calendar] of [
  ['en-US', 'Sun', 'October 2026', 'Oct 19, 2026', 'Days', 'Start', 'Calendar'],
  ['de-DE', 'Mo', 'Oktober 2026', '19.10.2026', 'Tage', 'Beginn', 'Kalender'],
  ['nl-NL', 'ma', 'oktober 2026', '19 okt 2026', 'Dagen', 'Begin', 'Kalender'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test('names and the first day of the week', async ({ page }) => {
      await open(page, usage, 'light', 320);
      await expect(page.getByRole('textbox', { name: `${days} ${start}` })).toHaveValue(value);
      await page.getByRole('button', { name: `${calendar} ${days}` }).click();
      await expect(page.getByRole('grid', { name: month })).toBeVisible();
      await expect(page.locator('[role="grid"] th').first()).toHaveText(first);
      await shot(page, `language-${locale}-320`);
    });
  });
}

for (const [timezoneId, from, to] of [
  ['Asia/Kolkata', '2026-10-24T18:30', '2026-10-25T18:30'],
  ['Asia/Kathmandu', '2026-10-24T18:15', '2026-10-25T18:15'],
  ['America/Los_Angeles', '2026-10-25T07:00', '2026-10-26T07:00'],
  ['Europe/Berlin', '2026-10-24T22:00', '2026-10-25T23:00'],
] as const) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId });
    test('a day is asked for by its instants', async ({ page }) => {
      await open(page, '/traces');
      await page.locator('[data-range]').click();
      const start = page.getByRole('textbox', { name: 'Days Start' });
      await start.fill('25/10/2026');
      await page.getByRole('textbox', { name: 'Days End' }).fill('2026-10-25');
      const asked = page.waitForRequest((one) => {
        const url = new URL(one.url());
        return url.pathname === '/saga/v1/traces' && url.searchParams.has('from');
      });
      await page.keyboard.press('Enter');
      const query = new URL((await asked).url()).searchParams;
      expect([query.get('from'), query.get('to')]).toEqual([`${from}:00.000Z`, `${to}:00.000Z`]);
      await expect(start).toHaveValue('25 Oct 2026');
    });
  });
}
