// A session that ends over typed text, in Chromium: the text stays under the dialog. Everything is
// invented. SHOTS names a folder for pictures.
import { expect, test } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [320, 1280]) {
    test(`the dialog over a typed message, ${scheme}, ${width} px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
      await page.clock.install();
      await signIn(page, console_.origin, 'admin', {
        '/huginn/v1/models': { data: [{ id: 'small' }] },
      });
      await page.goto(`${console_.origin}/console/playground`);
      const field = page.locator('textarea').first();
      await field.fill('half a sentence');
      // From here on the session is over: the next request finds that out.
      await page
        .context()
        .route(/\/(heimdall|odin|huginn|saga|muninn)\//, (route) =>
          route.request().url().endsWith('/heimdall/token')
            ? route.fulfill({ status: 400, json: { error: 'invalid_grant' } })
            : route.fulfill({
                status: 401,
                json: { error: { code: 'unauthorized', message: 'x' } },
              }),
        );
      await page.clock.fastForward('11:00');
      const dialog = page.getByRole('dialog', { name: 'Your session ended' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('link', { name: 'Sign in again' })).toBeVisible();
      await expect(field).toHaveValue('half a sentence');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const shots = process.env['SHOTS'];
      if (shots) {
        await page.screenshot({
          path: `${shots}/e2-ended-${scheme}-${width}.png`,
          animations: 'disabled',
        });
      }
    });
  }
}
