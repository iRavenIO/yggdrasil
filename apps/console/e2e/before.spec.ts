// A picture of every view, light and dark, wide and on a phone, to compare the look before a change
// with the look after it. It is no test of the suite: without PICTURES, the folder for the pictures,
// it does nothing. The names begin with the number of the view in views.ts.
//   npm run build && PICTURES=/some/folder npx playwright test apps/console/e2e/before.spec.ts
// Everything is invented, and the clock stands still, so that two runs can be laid side by side.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';
import {
  answers,
  between,
  now,
  openView,
  prepare,
  sizes,
  usage,
  views,
  type Size,
  type View,
} from './views';

const folder = process.env['PICTURES'];
/** A file that names the pictures to take, one in a line. Without it all are taken. */
const list = process.env['PICTURE_LIST'];
const named = list ? new Set(readFileSync(list, 'utf8').split(/\s+/)) : undefined;
const asked = (picture: string) => !named || named.has(picture);
test.skip(!folder, 'PICTURES names no folder');
test.describe.configure({ mode: 'parallel' });
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' });
// The machine may be busy. The limits only end what hangs.
test.setTimeout(600_000);

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

async function look(page: Page, view: View, theme: 'light' | 'dark', size: Size) {
  const [, width] = size;
  await openView(page, console_.origin, view, theme, size);
  await page.screenshot({
    path: join(folder!, `${view.no}-${view.name}-${theme}-${width}.png`),
    fullPage: !view.middle,
    animations: 'disabled',
  });
}

for (const view of views) {
  test(`${view.no} ${view.name} @pictures`, async ({ page }) => {
    const unanswered = await prepare(page, console_.origin, view);
    const missing: string[] = [];
    for (const theme of ['light', 'dark'] as const) {
      for (const size of view.sizes ?? [...sizes, ...(view.widths ? between : [])]) {
        if (!asked(`${view.no}-${view.name}-${theme}-${size[1]}`)) continue;
        // One look that cannot be reached does not take the others away.
        await look(page, view, theme, size).catch((error: Error) => {
          missing.push(`${theme} ${size[0]}: ${error.message.split('\n')[0]}`);
        });
      }
    }
    appendFileSync(
      join(folder!, 'taken.jsonl'),
      `${JSON.stringify({ no: view.no, name: view.name, path: view.path, missing, unanswered: [...new Set(unanswered)] })}\n`,
    );
    expect(missing).toEqual([]);
  });
}

/** How things look under the pointer, pressed, and with the focus of the keyboard. */
test('C51 parts @pictures', async ({ page }) => {
  await page.clock.setFixedTime(now);
  await signIn(page, console_.origin, 'owner', answers);
  await page.route('**/huginn/v1/usage?*', (one) =>
    one.fulfill({ json: usage(new URL(one.request().url())) }),
  );
  await page.setViewportSize({ width: 1280, height: 820 });
  const viewName = async (at: Page) => {
    await at.getByRole('button', { name: 'Saved views' }).click();
    return at.getByRole('dialog').getByRole('button', { name: /^Save/ });
  };
  const codeOf = async (at: Page) => {
    await at.getByRole('tab', { name: 'Raw' }).click();
    return at.locator('main pre');
  };
  const parts: [name: string, path: string, find: (page: Page) => Locator | Promise<Locator>][] = [
    ['main-button', '/', (at) => at.getByRole('link', { name: 'Raise the ceiling' })],
    ['button', '/', (at) => at.getByRole('link', { name: 'Open the health of routes' })],
    ['row', '/traces', (at) => at.getByRole('row').nth(3)],
    ['chip', '/traces', (at) => at.getByRole('button', { name: 'Refused only' })],
    ['chip-on', '/traces', (at) => at.getByRole('button', { name: 'Last 24 hours' })],
    ['chip-of-usage', '/usage?user=usr_1', (at) => at.getByRole('button', { name: /^Who: / })],
    ['step', '/traces/trc_1', (at) => at.getByRole('treeitem').nth(2)],
    ['disabled', '/traces', viewName],
    ['code', '/traces/trc_1', codeOf],
    ['tab', '/traces', (at) => at.getByRole('link', { name: 'Sessions' })],
    ['place', '/traces', (at) => at.getByRole('link', { name: 'Models' })],
  ];
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    for (const [name, path, find] of parts) {
      await page.goto(`${console_.origin}/console${path}`);
      const part = (await find(page)).first();
      await expect(part).toBeVisible();
      // It is drawn anew when its numbers come.
      await page.waitForLoadState('networkidle');
      const box = (await part.boundingBox())!;
      const wide = Math.min(box.width + 16, 700);
      const clip = { x: box.x - 8, y: box.y - 8, width: wide, height: box.height + 16 };
      const picture = async (state: string) => {
        if (!asked(`part-${name}-${theme}-${state}`)) return;
        await page.screenshot({
          path: join(folder!, `part-${name}-${theme}-${state}.png`),
          clip,
          animations: 'disabled',
        });
      };
      await page.mouse.move(700, 790);
      await picture('1-rest');
      await part.hover({
        position: { x: Math.min(20, box.width / 2), y: box.height / 2 },
        force: true,
      });
      await picture('2-hover');
      await page.mouse.down();
      await picture('3-pressed');
      await page.mouse.move(700, 790);
      await page.mouse.up();
      await page.keyboard.press('Tab');
      await part.focus();
      if (name !== 'disabled') await picture('4-focus');
    }
  }
});
