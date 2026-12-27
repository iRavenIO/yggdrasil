// Every view in Dutch, German and French, on a phone and wide: nothing is wider than the window, and no
// word of the English file is left where the language has its own. It takes long, so it runs on request:
//   npm run build && LANGUAGES=nl,de,fr npx playwright test apps/console/e2e/languages.spec.ts
// PICTURES names a folder for pictures.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { serveConsole } from './signed-in';
import { prepare, views } from './views';

const asked = (process.env['LANGUAGES'] ?? '').split(',').filter(Boolean);
const pictures = process.env['PICTURES'];
test.skip(asked.length === 0, 'LANGUAGES names no language');
test.describe.configure({ mode: 'parallel' });
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' });
test.setTimeout(300_000);

type Words = { [key: string]: string | Words };
const words = (code: string) => {
  const flat = new Map<string, string>();
  const walk = (at: Words, before: string) => {
    for (const [key, value] of Object.entries(at)) {
      if (typeof value === 'string') flat.set(before + key, value);
      else walk(value, `${before}${key}.`);
    }
  };
  const file = new URL(`../src/locales/${code}.json`, import.meta.url);
  walk(JSON.parse(readFileSync(file, 'utf8')) as Words, '');
  return flat;
};

/** The name of an invented space, which nobody translates. */
const invented = ['Notes'];

/** The English texts that the language says in another way wherever it says them. */
const english = (code: string) => {
  const own = words(code);
  const spoken = new Set(own.values());
  return [...words('en').values()].filter(
    (text) => !text.includes('{{') && !spoken.has(text) && !invented.includes(text),
  );
};

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  if (asked.length > 0) console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

for (const code of asked) {
  const left = english(code);
  for (const view of views) {
    test(`${code} ${view.no} ${view.name}`, async ({ page }) => {
      await page.addInitScript((one) => {
        window.localStorage.setItem('odin.console.language', one);
      }, code);
      await prepare(page, console_.origin, view);
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 820 });
        await page.goto(`${console_.origin}/console${view.path}`);
        const heading = page.getByRole('heading', { level: 1, includeHidden: true }).first();
        await expect(heading).toBeVisible({ timeout: 120_000 });
        await page.waitForTimeout(500);
        await expect(page.locator('html')).toHaveAttribute('lang', code);
        const found = await page.evaluate((texts) => {
          const known = new Set(texts);
          const seen = new Set<string>();
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) seen.add(walker.currentNode.textContent?.trim() ?? '');
          for (const one of document.querySelectorAll('[aria-label], [placeholder], [title]'))
            for (const name of ['aria-label', 'placeholder', 'title'])
              seen.add(one.getAttribute(name) ?? '');
          return [...seen].filter((text) => known.has(text));
        }, left);
        if (pictures)
          await page.screenshot({
            path: join(pictures, `${code}-${view.no}-${view.name}-${width}.png`),
            fullPage: true,
          });
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect.soft(found, `English at ${width}`).toEqual([]);
        expect.soft(over, `wider than ${width}`).toBeLessThanOrEqual(0);
      }
    });
  }
}
