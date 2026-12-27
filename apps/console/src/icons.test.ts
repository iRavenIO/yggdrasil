// The icons of the browser are the files of the design, and index.html and the manifest name files that
// are there.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const design = (path: string) => at(`../../design/iraven/icon/${path}`);

const from: Record<string, string> = {
  'odin.svg': 'odin-web.svg',
  'odin-512.png': 'png/odin-web-512.png',
  'odin-tab-32-dark.png': 'png/odin-tab-32-dark.png',
  'odin-tab-32.png': 'png/odin-tab-32.png',
  'odin-tab.svg': 'odin-tab.svg',
  'odin-touch-180.png': 'png/odin-touch-180.png',
};

test('each icon is the file of the design', () => {
  expect(readdirSync(at('public/icons')).sort()).toEqual(Object.keys(from).sort());
  for (const [ours, theirs] of Object.entries(from)) {
    expect(
      readFileSync(at(`public/icons/${ours}`)).equals(readFileSync(design(theirs))),
      ours,
    ).toBe(true);
  }
});

test('the page and the manifest name files that are there', () => {
  const page = readFileSync(at('index.html'), 'utf8');
  const named = [...page.matchAll(/<link\s+rel="([^"]+)"\s+href="\/([^"]+)"/g)];
  expect(named.map((one) => one[1])).toEqual([
    'icon',
    'icon',
    'icon',
    'apple-touch-icon',
    'manifest',
  ]);
  for (const one of named) expect(existsSync(at(`public/${one[2]}`)), one[2]).toBe(true);
  const manifest = JSON.parse(readFileSync(at('public/odin.webmanifest'), 'utf8')) as {
    icons: { src: string }[];
  };
  expect(manifest.icons).toHaveLength(3);
  for (const { src } of manifest.icons) expect(existsSync(at(`public/${src}`)), src).toBe(true);
});

test('the icon of the tab has no background and follows light and dark', () => {
  const tab = readFileSync(at('public/icons/odin-tab.svg'), 'utf8');
  expect(tab).not.toContain('<rect');
  expect(tab).toContain('prefers-color-scheme:dark');
  const page = readFileSync(at('index.html'), 'utf8');
  for (const [, href] of page.matchAll(/<link\s+rel="icon"\s+href="([^"]+)"/g)) {
    expect(href).toMatch(/^\/icons\/odin-tab/);
  }
});
