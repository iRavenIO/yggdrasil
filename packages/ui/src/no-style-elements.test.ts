import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { stylesheetSingleton } from '../vite/constructed-sheet.js';
import { makesStyleElement } from '../vite/check.js';
import { noStyleElements, transformStyles } from '../vite/index.js';

const require = createRequire(import.meta.url);

/** The folder of an installed package, from the file Node would load. */
function home(name: string, from = require) {
  let folder = dirname(from.resolve(name));
  while (!folder.endsWith(join('node_modules', name))) folder = dirname(folder);
  return folder;
}
const radix = createRequire(require.resolve('radix-ui'));
const scrollLock = createRequire(radix.resolve('@radix-ui/react-dialog'));
const editor = createRequire(require.resolve('@codemirror/view'));

describe('the libraries of a bundle', () => {
  it.each([
    ['sonner', () => join(home('sonner'), 'dist/index.mjs')],
    [
      'react-style-singleton',
      () =>
        join(
          home('react-style-singleton', createRequire(scrollLock.resolve('react-remove-scroll'))),
          'dist/es2015/singleton.js',
        ),
    ],
    ['the select of Radix', () => join(home('@radix-ui/react-select', radix), 'dist/index.mjs')],
    ['style-mod', () => join(home('style-mod', editor), 'src/style-mod.js')],
  ])('%s makes no style element after the change', (_, file) => {
    const path = file();
    const code = readFileSync(path, 'utf8');
    expect(makesStyleElement(code)).toBe(true);
    const changed = transformStyles(code, path);
    expect(changed).toBeDefined();
    expect(makesStyleElement(changed!)).toBe(false);
  });

  it('stops when a library has moved the place', () => {
    expect(() => transformStyles('', '/node_modules/sonner/dist/index.mjs')).toThrow('changed');
  });
});

describe('the sheet that locks the page behind a dialog', () => {
  class Sheet {
    css = '';
    replaceSync(css: string) {
      this.css = css;
    }
  }
  afterEach(() => vi.unstubAllGlobals());

  it('is adopted by the first user and dropped by the last, beside the other sheets', () => {
    vi.stubGlobal('CSSStyleSheet', Sheet);
    const other = new Sheet();
    vi.stubGlobal('document', { adoptedStyleSheets: [other] });
    const sheet = stylesheetSingleton();
    sheet.add('body { overflow: hidden }');
    sheet.add('body { overflow: hidden }');
    expect(document.adoptedStyleSheets).toHaveLength(2);
    expect((document.adoptedStyleSheets[1] as unknown as Sheet).css).toContain('hidden');
    sheet.remove();
    expect(document.adoptedStyleSheets).toHaveLength(2);
    sheet.remove();
    expect(document.adoptedStyleSheets).toEqual([other]);
  });
});

describe('the fonts of a bundle', () => {
  it('go out with their licences', () => {
    const emitted: { fileName: string; source: string }[] = [];
    const plugin = noStyleElements();
    const run = plugin.generateBundle as unknown as (this: object) => void;
    run.call({ emitFile: (file: (typeof emitted)[number]) => emitted.push(file) });
    expect(emitted.map((one) => one.fileName)).toEqual([
      'licences/OFL-inter.txt',
      'licences/OFL-jetbrains-mono.txt',
      'licences/OFL-schibsted-grotesk.txt',
    ]);
    for (const one of emitted) expect(one.source).toContain('SIL OPEN FONT LICENSE');
  });
});
