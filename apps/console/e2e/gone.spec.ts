// An object that is gone, and "Cancel" over typed text, in Chromium. Everything is invented. SHOTS
// names a folder for pictures.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

const picture = async (page: Page, name: string) => {
  const shots = process.env['SHOTS'];
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, animations: 'disabled' });
};

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [320, 1280]) {
    test(`gone, and cancel, ${scheme}, ${width} px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
      await signIn(page, console_.origin, 'admin', {
        '/saga/v1/review-queues': { review_queues: [] },
        '/saga/v1/score-configs': { score_configs: [] },
      });
      await page.goto(`${console_.origin}/console/review/rvq_gone`);
      await expect(page.getByRole('link', { name: 'Back to the list' })).toBeVisible();
      await picture(page, `e3-gone-${scheme}-${width}`);
      await page.getByRole('link', { name: 'Back to the list' }).click();
      await expect(page).toHaveURL(/\/console\/review$/);
      await page.goto(`${console_.origin}/console/scores`);
      await page.getByRole('button', { name: /score/i }).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox').first().fill('half a name');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
      await picture(page, `e3-cancel-${scheme}-${width}`);
    });
  }
}
