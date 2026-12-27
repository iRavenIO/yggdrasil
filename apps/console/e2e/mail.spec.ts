// The built emails at 320 px with a word of 60 letters and a name of 80: nothing is wider than the
// screen. Everything is invented.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

import { answer } from '../../../scripts/build-mail.mjs';

const folder = fileURLToPath(new URL('../../../mail', import.meta.url));
// The colour of the sample that the templates come with.
const samples: Record<string, { brand_color?: string }> = JSON.parse(
  readFileSync(join(folder, 'sample.json'), 'utf8'),
);
const colour = Object.values(samples).find((one) => one.brand_color)?.brand_color ?? '';
const word = 'w'.repeat(60);
const name = 'N'.repeat(80);
const values: Record<string, string> = {
  brand_name: name,
  client_name: name,
  role: name,
  brand_color: colour,
  brand_accent: colour,
  brand_on_accent: colour,
  brand_logo_url: '',
  brand_logo_dark_url: '',
  link: `https://odin.example.test/verify?token=${'t'.repeat(120)}`,
};

for (const language of readdirSync(folder).filter((one) => /^[a-z]{2}$/.test(one))) {
  const mails = readdirSync(join(folder, language)).filter((one) => one.endsWith('.html'));
  test(`the emails in ${language} fit a screen of 320 px`, async ({ page }) => {
    expect(mails.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.context().route('**/*', (route) => route.abort());
    for (const file of mails) {
      const html = answer(folder, language, file.slice(0, -'.html'.length)).html.replace(
        /\{\{([A-Za-z0-9_]+)\}\}/g,
        (_: string, key: string) => values[key] ?? word,
      );
      await page.setContent(html);
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), file)
        .toBeLessThanOrEqual(320);
    }
    await page.screenshot({
      path: join(process.env['SHOTS'] ?? test.info().outputDir, `e5-mail-${language}.png`),
      fullPage: true,
    });
  });
}
