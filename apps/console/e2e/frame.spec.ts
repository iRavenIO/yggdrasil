// The frame at each width, as a browser lays it out: the sidebar with words, the rail of icons, and
// the bar at the bottom of a phone. The answers are made up.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({ timezoneId: 'Europe/Berlin', locale: 'en-GB' });

async function open(page: Page, width: number) {
  await signIn(page, console_.origin, 'owner', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Northwind', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/huginn/v1/usage': { rows: [], totals: { calls: 0, credits: 0 }, behind_seconds: 0 },
    '/huginn/v1/admin/health': { routes: [] },
    '/huginn/v1/admin/providers': { providers: [], next_cursor: null },
    '/huginn/v1/admin/models': { models: [], next_cursor: null },
    '/heimdall/v1/members': { members: [], next_cursor: null },
    '/saga/v1/traces': { traces: [], next_cursor: null },
    '/saga/v1/views': { views: [], next_cursor: null },
    '/saga/v1/trace-counts': { all: 0, failed: 0, refused: 0, slow: 0 },
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${console_.origin}/console/`);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
}

const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const shortcuts = (page: Page) => page.getByRole('navigation', { name: 'Shortcuts' });

for (const [width, side] of [
  [360, 0],
  [390, 0],
  [768, 48],
  [899, 48],
  [900, 220],
  [1024, 220],
  [1280, 220],
  [1600, 220],
] as const) {
  test(`at ${width} the sidebar takes ${side} and nothing scrolls sideways`, async ({ page }) => {
    await open(page, width);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(width);
    const start = await page.getByRole('main').evaluate((at) => at.getBoundingClientRect().left);
    expect(Math.round(start)).toBe(side);
    await expect(shortcuts(page)).toBeVisible({ visible: side === 0 });
  });
}

test('the rail says the name of a place on focus and on hover', async ({ page }) => {
  await open(page, 800);
  const traces = main(page).getByRole('link', { name: 'Traces' });
  await traces.focus();
  await expect(page.getByRole('tooltip')).toHaveText('Traces');
  await main(page).getByRole('link', { name: 'Models' }).hover();
  await expect(page.getByRole('tooltip')).toHaveText('Models');
});

test('on a phone "All" opens every place from the bottom, as wide as the window', async ({
  page,
}) => {
  await open(page, 390);
  expect(await shortcuts(page).getByRole('listitem').count()).toBe(5);
  const bar = (await shortcuts(page).boundingBox())!;
  expect(Math.round(bar.y + bar.height)).toBe(800);
  await shortcuts(page).getByRole('button', { name: 'All' }).click();
  const dialog = page.getByRole('dialog', { name: 'All' });
  const box = (await dialog.boundingBox())!;
  expect([box.x, box.width, Math.round(box.y + box.height)]).toEqual([0, 390, 800]);
  for (const link of await dialog.getByRole('link').all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await dialog.getByRole('link', { name: 'Traces' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/traces$/);
});

test('the ground of the sidebar goes on to the end of a long page', async ({ page }) => {
  await open(page, 1280);
  await page.getByRole('main').evaluate((at) => (at.style.minHeight = '3000px'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const { ground, places } = await main(page).evaluate((nav) => {
    let at: HTMLElement = nav;
    while (!at.className.includes('bg-frame')) at = at.parentElement!;
    return {
      ground: at.getBoundingClientRect().bottom,
      places: nav.getBoundingClientRect().top,
    };
  });
  expect(ground).toBeGreaterThanOrEqual(800);
  expect(places).toBeGreaterThanOrEqual(0);
});

test('on a phone the bar at the bottom covers neither the end of a page nor what has the focus', async ({
  page,
}) => {
  await open(page, 390);
  await page.getByRole('main').evaluate((at) => {
    const all = Array.from({ length: 60 }, (_, n) => {
      const one = document.createElement('button');
      one.textContent = `Row ${n}`;
      one.style.display = 'block';
      return one;
    });
    at.append(...all);
  });
  const top = async () => (await shortcuts(page).boundingBox())!.y;
  const middle = page.getByRole('button', { name: 'Row 30', exact: true });
  await middle.focus();
  const box = (await middle.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(await top());
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = (await page.getByRole('button', { name: 'Row 59', exact: true }).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(await top());
});
