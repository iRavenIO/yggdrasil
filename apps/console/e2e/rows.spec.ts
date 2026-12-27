// Long lists in Chromium: a list ends on the line of a row, and what belongs to a row stays in its card.
// The answers are made up.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({ timezoneId: 'Europe/Berlin', locale: 'en-GB' });

const long = 'an answer to a question about a parcel that did not arrive on the day that was named';
const trace = (n: number) => ({
  trace: `trc_${n}`,
  first_at: '2026-12-01T10:00:00Z',
  last_at: '2026-12-01T10:00:01Z',
  root_name: n % 3 ? `answer-${n}` : long,
  root_kind: 'call',
  user: 'usr_1',
  session: 'ses_1',
  spans: 41,
  calls: 40,
  errors: n % 4 ? 0 : 1,
  ms: 1200 * n,
  input_token: 1,
  output_token: 2,
  credits: 1000 * n,
  names: [],
  models: ['large-1'],
  tags: {},
  scores: [],
  call: null,
});
const tree = {
  trace: trace(1),
  spans: Array.from({ length: 6 }, (_, n) => ({
    span: `s${n}`,
    parent: n ? 's0' : '',
    kind: n ? 'call' : 'agent',
    name: `step ${n}`,
    at: '2026-12-01T10:00:00Z',
    ms: 100,
    first_ms: 20,
    status: 'ok',
    code: '',
    credits: 1000,
    guard_credits: 0,
    usage: {},
    tags: {},
    meta: {},
    tries: [],
    guards: [],
  })),
  scores: [],
  content: false,
  truncated: false,
};
const model = (n: number) => ({
  id: `mdl_${n}`,
  slug: n === 1 ? long.replaceAll(' ', '-') : `model-${n}`,
  doors: ['openai_chat'],
  context_tokens: 200_000,
  output_tokens: 32_000,
  policy: 'priority',
  retries: 1,
  enabled: true,
  version: 1,
});
const none = Object.fromEntries(
  [
    ...['cached_input_token', 'cache_write_token', 'reasoning_token', 'image', 'audio_second'],
    ...['video_second', 'character', 'request', 'guard_credits', 'saved_credits'],
  ].map((one) => [one, 0]),
);
const day = (n: number) => ({
  ...none,
  day: `2026-12-${String(n + 1).padStart(2, '0')}`,
  model: 'large-1',
  calls: 10,
  input_token: 100,
  output_token: 30,
  credits: 1_000_000,
});

async function open(page: Page, path: string, there = page.locator('tr[data-index]').first()) {
  await signIn(page, console_.origin, 'owner', {
    '/odin/v1/me': { id: 'usr_1', display_name: 'Made up', role: 'owner' },
    '/odin/v1/status': { products: [], disabled: false },
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/huginn/v1/usage': {
      rows: Array.from({ length: 24 }, (_, n) => day(n)),
      totals: { ...day(0), calls: 240 },
      behind_seconds: 0,
    },
    '/huginn/v1/admin/models': { models: Array.from({ length: 30 }, (_, n) => model(n + 1)) },
    '/huginn/v1/admin/routes': { routes: [], next_cursor: null },
    '/huginn/v1/admin/providers': { providers: [], next_cursor: null },
    '/huginn/v1/admin/prices': { prices: [], next_cursor: null },
    '/saga/v1/traces': {
      traces: Array.from({ length: 60 }, (_, n) => trace(n + 1)),
      next_cursor: null,
    },
    '/saga/v1/traces/trc_1': tree,
    '/saga/v1/views': { views: [], next_cursor: null },
    '/saga/v1/trace-counts': { all: 60, failed: 15, refused: 0, slow: 0 },
  });
  await page.goto(`${console_.origin}/console${path}`);
  await expect(there).toBeVisible({ timeout: 60_000 });
}

/** How far the frame of the table ends from the line of a row, and how much it hides at its side. */
const frame = (page: Page) =>
  page.evaluate(() => {
    const at = document.querySelector<HTMLElement>('main [data-virtual]')!;
    const box = at.getBoundingClientRect();
    const end = box.bottom - (at.offsetHeight - at.clientHeight) / 2;
    const rows = [...at.querySelectorAll('tr[data-index]')].map(
      (row) => row.getBoundingClientRect().bottom - end,
    );
    return {
      off: Math.min(...rows.map(Math.abs)),
      drawn: rows.filter((one) => one <= 1).length,
      sideways: at.scrollWidth - at.clientWidth,
    };
  });

for (const path of [
  '/traces',
  '/models',
  '/usage?from=2026-12-01&to=2026-12-24&group_by=day,model',
]) {
  for (const width of [390, 768, 1024, 1280]) {
    test(`${path} at ${width}: the list ends on a row and hides nothing at its side`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 820 });
      await open(page, path);
      await expect.poll(() => frame(page).then(({ off }) => off)).toBeLessThanOrEqual(1);
      const { drawn, sideways } = await frame(page);
      expect(drawn).toBeGreaterThan(1);
      expect(sideways).toBeLessThanOrEqual(0);
    });
  }
}

test('the numbers of the usage page are seen first, also on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, '/usage');
  const cost = await page.locator('main dt', { hasText: 'Cost' }).first().boundingBox();
  expect(cost!.y).toBeLessThan(400);
});

for (const path of ['/traces', '/models', '/usage']) {
  test(`${path}: every card begins on a whole pixel, so that its line is sharp`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 820 });
    await open(page, path);
    const off = await page.evaluate(() =>
      [...document.querySelectorAll('main .bg-card, main .md\\:bg-card')]
        .map((one) => one.getBoundingClientRect())
        .filter(({ width }) => width > 0)
        .map(({ x, y }) => [x, y])
        .filter(
          ([x, y]) => Math.abs(x! - Math.round(x!)) > 0.02 || Math.abs(y! - Math.round(y!)) > 0.02,
        ),
    );
    expect(off).toEqual([]);
  });
}

test('on a phone the filters are a sheet at the bottom, as wide as the window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, '/traces');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect
    .poll(async () => {
      const box = (await sheet.boundingBox())!;
      return [box.x, box.width, Math.round(box.y + box.height)];
    })
    .toEqual([0, 390, 800]);
  expect((await sheet.boundingBox())!.y).toBeGreaterThanOrEqual(0);
});

for (const width of [768, 1024, 1280, 1680]) {
  test(`at ${width} the window of the filters stays in the column of the page`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 820 });
    await open(page, '/traces');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const inside = await page.evaluate(() => {
      const main = document.querySelector('main')!;
      const column = main.firstElementChild!.getBoundingClientRect();
      const box = document.querySelector('[role=dialog]')!.getBoundingClientRect();
      return [box.left - column.left, column.right - box.right];
    });
    for (const room of inside) expect(room).toBeGreaterThanOrEqual(-1);
  });
}

test('a list that shows a part says so and shows all of it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await open(page, '/traces');
  await expect(page.getByText(/^\d+ of 60 rows$/)).toBeVisible();
  await page.getByRole('button', { name: 'Show all', exact: true }).click();
  await expect(page.locator('tr[data-index="59"]')).toBeAttached();
  expect((await frame(page)).drawn).toBe(60);
  await page.getByRole('button', { name: 'Show fewer' }).click();
  await expect(page.getByText(/^\d+ of 60 rows$/)).toBeVisible();
});

test('on a phone the chosen step opens as a sheet from the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, '/traces/trc_1', page.getByRole('treeitem').first());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('treeitem').nth(1).click();
  const sheet = page.getByRole('dialog', { name: 'The chosen step' });
  await expect
    .poll(async () => {
      const box = (await sheet.boundingBox())!;
      return Math.round(box.y + box.height);
    })
    .toBe(800);
});

// Three steps can be told apart by eye. The title of the page stands beside them, and what is typed
// on a phone has 16, or the browser enlarges the page.
for (const [path, there] of [
  ['/', 'main dt'],
  ['/traces', 'tr[data-index]'],
  ['/traces/trc_1', '[role=treeitem]'],
  ['/models', 'tr[data-index]'],
  ['/usage?group_by=day,model', 'tr[data-index]'],
] as const) {
  for (const width of [390, 1280]) {
    test(`${path} at ${width}: at most three sizes of text beside the title`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await open(page, path, page.locator(there).first());
      const sizes = await page.evaluate(() => {
        const found: Record<string, string> = {};
        const walk = document.createTreeWalker(
          document.querySelector('main')!,
          NodeFilter.SHOW_TEXT,
        );
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
          const at = node.parentElement!;
          if (!node.textContent!.trim() || at.closest('h1, input, textarea, select, svg title'))
            continue;
          const { width: wide, height } = at.getBoundingClientRect();
          if (wide <= 1 || height <= 1) continue;
          found[getComputedStyle(at).fontSize] ??= node.textContent!.trim().slice(0, 40);
        }
        return found;
      });
      expect(Object.keys(sizes).length, JSON.stringify(sizes)).toBeLessThanOrEqual(3);
      expect(Object.keys(sizes).length).toBeGreaterThan(1);
    });
  }
}
