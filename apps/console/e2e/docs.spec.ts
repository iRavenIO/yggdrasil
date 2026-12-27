// The pictures of the console for the documentation of the site, light and dark. Everything on them is
// invented, and the clock stands still. It is no test of the suite: without DOC_PICTURES, the folder for
// the pictures, it does nothing.
//   npm run build && DOC_PICTURES=/some/folder npx playwright test apps/console/e2e/docs.spec.ts
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { test } from '@playwright/test';

import { serveConsole } from './signed-in';
import { openView, prepare, views } from './views';

const folder = process.env['DOC_PICTURES'];
const shown = [
  'overview',
  'first-call',
  'alerts',
  'user',
  'sign-in-of-users',
  'key',
  'application',
  'provider',
  'model',
  'name',
  'rule',
  'guard',
  'try-a-call',
  'ceilings',
  'usage',
  'health',
  'traces',
  'trace',
  'experiment',
  'prompt',
  'playground-answered',
  'space',
  'shared-space',
  'settings-odin',
  'stores',
  'webhook',
  'brand',
  'installer-owner',
];

test.skip(!folder, 'DOC_PICTURES names no folder');
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB', deviceScaleFactor: 1.5 });
test.setTimeout(600_000);

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  if (!folder) return;
  // The program that serves the pages is built first, which takes long on a busy machine.
  test.setTimeout(600_000);
  mkdirSync(folder, { recursive: true });
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

for (const name of shown) {
  test(`${name} @pictures`, async ({ page }) => {
    const view = views.find((one) => one.name === name);
    if (!view) throw new Error(`there is no view ${name}`);
    await prepare(page, console_.origin, view);
    for (const theme of ['light', 'dark'] as const) {
      await openView(page, console_.origin, view, theme, ['desktop', 1280, 820]);
      // The answer stands below what is asked.
      if (name === 'playground-answered') await page.evaluate(() => window.scrollTo(0, 1e6));
      await page.screenshot({
        path: join(folder!, `console-${name}-${theme}.png`),
        animations: 'disabled',
      });
    }
  });
}
