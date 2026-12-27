// The page of a share link in Chromium: no session, four states, a large trace, 360 px, light and
// dark, and the keyboard. Everything is invented. SHOTS names a folder for pictures.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

const token = 'a'.repeat(43);
const at = '2026-12-01T10:00:00Z';
const span = (n: number) => ({
  span: `spn_${n}`,
  parent: n ? 'spn_0' : '',
  kind: n ? 'tool' : 'agent',
  name: n ? `look-up ${n}` : 'support-reply',
  source: 'gateway',
  at,
  ms: 900,
  first_ms: 100,
  status: 'ok',
  code: '',
  model_name: '',
  model: '',
  provider: '',
  route: '',
  door: '',
  rule: '',
  policy: '',
  cached: false,
  stream: false,
  prompt_name: '',
  prompt_version: 0,
  usage: {},
  credits: 5,
  guard_credits: 0,
  tags: {},
  meta: {},
  level: 'all',
  held_credits: 0,
  withheld: false,
  stands_for: 0,
  input:
    '{"messages":[{"role":"user","content":"<script>document.title=1</script> Where is my order?"}]}',
  output: 'It left the warehouse today.',
  media: [],
  cut: [],
});
const tree = {
  trace: {
    trace: 'trc_1',
    first_at: at,
    last_at: at,
    root_name: 'support-reply',
    root_kind: 'agent',
    spans: 2000,
    calls: 1,
    errors: 0,
    ms: 4200,
    input_token: 1200,
    output_token: 340,
    credits: 50000,
  },
  spans: Array.from({ length: 2000 }, (_, n) => span(n)),
  scores: [],
  content: true,
  expires_at: '2026-12-02T10:00:00Z',
};

async function open(page: Page, status: number) {
  const asked: string[] = [];
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    asked.push(url.pathname);
    if (url.pathname === `/saga/shared/${token}`) {
      return status === 200
        ? route.fulfill({ json: tree })
        : route.fulfill({ status, json: { error: { code: 'x', message: 'x' } } });
    }
    return url.origin === console_.origin ? route.continue() : route.abort();
  });
  await page.goto(`${console_.origin}/console/shared-trace#${token}`);
  return asked;
}

const picture = async (page: Page, name: string) => {
  if (process.env['SHOTS'])
    await page.screenshot({ path: `${process.env['SHOTS']}/${name}.png`, animations: 'disabled' });
};
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const scheme of ['light', 'dark'] as const) {
  test(`a large trace at 360 px, ${scheme}, by keyboard`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 360, height: 780 });
    const asked = await open(page, 200);
    await expect(page.getByRole('heading', { name: 'support-reply' })).toBeVisible();
    expect(await page.title()).toBe('Shared trace');
    expect(await page.getByRole('treeitem').count()).toBeLessThan(200);
    expect(await fits(page)).toBe(true);
    await picture(page, `e1-shared-${scheme}-360`);
    await page.getByRole('treeitem').first().focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await picture(page, `e1-shared-step-${scheme}-360`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(asked.filter((path) => /^\/(odin|heimdall|muninn|huginn|saga)\//.test(path))).toEqual([
      `/saga/shared/${token}`,
    ]);
  });
}

test('wide', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 200);
  await expect(page.getByRole('heading', { name: 'support-reply' })).toBeVisible();
  await picture(page, 'e1-shared-wide');
});

for (const [status, name, heading] of [
  [404, 'gone', 'This link does not work'],
  [429, 'busy', 'Too busy to show this now'],
  [502, 'away', 'The server does not answer'],
] as const) {
  test(`a link that is ${name}`, async ({ page }) => {
    await open(page, status);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
        await expect(page.getByRole('heading', { name: heading })).toBeVisible();
        expect(await fits(page)).toBe(true);
        await picture(page, `e1-shared-${name}-${scheme}-${width}`);
      }
    }
  });
}
