// The charts in Chromium on the overview and on usage, at 320 px and wide, light, dark and from right
// to left: nothing is cut off, the keyboard reads every place, and nothing moves once it is drawn.
// The numbers are invented. SHOTS names a folder for pictures.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

// Half a day after the clock of Berlin went back, so one hour of the overview came twice.
const now = new Date('2026-10-25T10:20:00Z');
test.use({ timezoneId: 'Europe/Berlin' });

const pad = (n: number) => String(n).padStart(2, '0');
const hourly = [
  ...Array.from({ length: 12 }, (_, i) => `2026-10-24T${pad(i + 12)}:00`),
  ...Array.from({ length: 12 }, (_, i) => `2026-10-25T${pad(i)}:00`),
].flatMap((hour, i) => [
  { hour, status: 'ok', calls: 1200 + ((i * 977) % 2300), credits: 9_000_000 },
  { hour, status: 'refused', calls: 0, refused: i % 5 === 0 ? 1 + i * 11 : 0, credits: 0 },
]);
const models = Array.from({ length: 12 }, (_, i) => `made-up-model-${i + 1}`);
const daily = Array.from({ length: 28 }, (_, day) => day)
  .filter((day) => day !== 9 && day !== 10)
  .flatMap((day) =>
    models.map((model, i) => ({
      day: `2026-09-${pad(day + 1)}`,
      model,
      calls: 4,
      credits: Math.round((1_900_000_000 / (i + 1) ** 2) * (1 + ((day * 7 + i) % 5) / 5)),
    })),
  );
const totals = { calls: 9, credits: 9 };

async function open(
  page: Page,
  path: string,
  look: string,
  width: number,
  rows?: object[],
  at = now,
) {
  await page.clock.setFixedTime(at);
  await page.emulateMedia({ colorScheme: look === 'dark' ? 'dark' : 'light' });
  await page.setViewportSize({ width, height: 900 });
  if (look === 'rtl') {
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () => (document.documentElement.dir = 'rtl')),
    );
  }
  // Every size that the chart ever has, from its first frame on.
  await page.addInitScript(() => {
    const sizes = new Set<string>();
    Object.assign(window, { sizes });
    const look = () => {
      const chart = document.querySelector('figure');
      // While it waits for its marks there is no picture yet.
      if (chart?.querySelector('svg[data-chart]')) {
        sizes.add(`${chart.offsetHeight} ${chart.querySelector('svg')?.getAttribute('width')}`);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  const usage = rows ?? (path === '/' ? hourly : daily);
  await signIn(page, console_.origin, 'owner', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/odin/v1/events': {
      events: ['2026-10-25T01:30:00Z', '2026-10-25T08:10:00Z', '2026-10-25T09:05:00Z'].map(
        (at, i) => ({
          id: `evt_${i}`,
          at,
          type: 'huginn.ceiling.updated',
          product: 'huginn',
          actor: { kind: 'member', id: 'usr_1' },
          subject: { kind: 'ceiling', id: 'cei_1' },
          data: {},
        }),
      ),
      next_cursor: null,
    },
    '/huginn/v1/usage': { rows: usage, totals, behind_seconds: 0 },
    '/huginn/v1/ceilings': { ceilings: [] },
    '/huginn/v1/ceilings/state': { cells: [] },
  });
  await page.goto(`${console_.origin}/console${path}`);
}

/** What stands out of the picture or of the window. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const picture = document.querySelector('svg[data-chart]')!.getBoundingClientRect();
    const all = document.querySelectorAll('svg[data-chart] :is(text, [data-bar]), [data-tooltip]');
    return [...all]
      .filter((one) => {
        const box = one.getBoundingClientRect();
        return (
          box.left < picture.left - 1 ||
          box.right > Math.min(picture.right, window.innerWidth) + 1 ||
          (!one.matches('[data-tooltip]') &&
            (box.top < picture.top - 1 || box.bottom > picture.bottom + 1))
        );
      })
      .map((one) => one.outerHTML.slice(0, 160));
  });

/** Names on the axes that run into each other. */
const touching = (page: Page) =>
  page.evaluate(() =>
    ['x', 'y'].flatMap((axis) => {
      const boxes = [...document.querySelectorAll(`[data-tick="${axis}"]`)].map((one) =>
        one.getBoundingClientRect(),
      );
      return boxes.filter((a, i) =>
        boxes
          .slice(i + 1)
          .some(
            (b) =>
              a.left < b.right && b.left < a.right && a.top < b.bottom - 2 && b.top < a.bottom - 2,
          ),
      ).length;
    }),
  );

const charts = [
  { path: '/', name: 'Calls in each hour', places: 23, first: /13:00/, last: /11:00/ },
  {
    path: '/usage?from=2026-09-01&to=2026-09-28&group_by=day,model',
    name: 'Cost over time',
    places: 28,
    first: /^Sep 1:/,
    last: /^Sep 28:/,
  },
];

for (const { path, name, places, first, last } of charts) {
  for (const width of [320, 1440]) {
    for (const look of ['light', 'dark', 'rtl']) {
      test(`${name} at ${width} px, ${look}`, async ({ page }) => {
        await open(page, path, look, width);
        const reader = page.getByRole('slider', { name });
        await expect(reader).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expect(page.locator('[data-mark]')).toHaveCount(path === '/' ? 3 : 0);
        const shots = process.env['SHOTS'];
        const file = `${shots}/${path === '/' ? 'overview' : 'usage'}-${look}-${width}`;
        if (shots) await page.locator('figure').screenshot({ path: `${file}.png` });

        await reader.focus();
        await expect(reader).toHaveAttribute('aria-valuemax', String(places));
        await expect(reader).toHaveAttribute('aria-valuetext', first);
        // Later is to the right in every language.
        for (let place = 1; place <= places; place++) {
          await expect(reader).toHaveAttribute('aria-valuenow', String(place));
          await expect(page.locator('[data-tooltip]')).toBeVisible();
          expect(await outside(page)).toEqual([]);
          if (shots && place === Math.round(places / 2)) {
            await page.locator('figure').screenshot({ path: `${file}-read.png` });
          }
          await page.keyboard.press('ArrowRight');
        }
        await expect(reader).toHaveAttribute('aria-valuetext', last);
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-tooltip]')).toHaveCount(0);

        expect(await touching(page)).toEqual([0, 0]);
        // One size from the first frame on, and no part of it that moves.
        expect(
          await page.evaluate(() => [...(window as unknown as { sizes: Set<string> }).sizes]),
        ).toHaveLength(1);
        expect(
          await page.evaluate(
            () => document.querySelector('figure')!.getAnimations({ subtree: true }).length,
          ),
        ).toBe(0);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
        ).toBe(true);
      });
    }
  }
}

for (const wide of [320, 1000]) {
  test(`85 hours in ${wide} px have names that do not touch`, async ({ page }) => {
    await open(
      page,
      '/usage?from=2026-10-20&to=2026-10-23&group_by=hour',
      'light',
      1280,
      [
        { hour: '2026-10-20T00:00', calls: 1, credits: 9_000_000 },
        { hour: '2026-10-23T12:00', calls: 1, credits: 7_000_000 },
      ],
      new Date('2026-10-23T10:20:00Z'),
    );
    const reader = page.getByRole('slider', { name: 'Cost over time' });
    await expect(reader).toHaveAttribute('aria-valuemax', '85');
    const picture = page.locator('svg[data-chart]');
    const width = () => picture.getAttribute('width').then(Number);
    // The picture is as wide as named; 320 is the window, less the margins and those of the card.
    await page.setViewportSize({
      width: wide === 320 ? 320 : 1280 + wide - (await width()),
      height: 900,
    });
    await expect.poll(width).toBe(wide === 320 ? 254 : wide);
    expect(await page.locator('[data-tick="x"]').count()).toBeGreaterThan(wide === 320 ? 0 : 3);
    expect(await touching(page)).toEqual([0, 0]);
    expect(await outside(page)).toEqual([]);
  });
}

test('the pointer reads the place it is over, and the chart follows the window', async ({
  page,
}) => {
  await open(page, '/', 'light', 1440);
  const reader = page.getByRole('slider', { name: 'Calls in each hour' });
  const bar = page.locator('[data-bar]').last();
  await bar.hover();
  await expect(reader).toHaveAttribute('aria-valuenow', '23');
  await expect(page.locator('[data-tooltip]')).toContainText('11:00');
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-tooltip]')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect
    .poll(() => page.locator('svg[data-chart]').getAttribute('width').then(Number))
    .toBeLessThan(390);
  expect(await outside(page)).toEqual([]);
});

test('the hour that came twice is one place that says so', async ({ page }) => {
  await open(page, '/', 'light', 1440);
  const table = page.getByRole('table', { name: 'Calls in each hour' });
  await expect(table.getByRole('rowheader', { name: '02:00, two hours' })).toHaveCount(1);
});
