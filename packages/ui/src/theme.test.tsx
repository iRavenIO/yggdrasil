/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'vite';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { colours, scales } from './__fixtures__/expected';
import { applyBrand, brandTokens, contrast, type Theme } from './theme';
import { ThemeSample } from './theme.sample';
import { css as tokens, themes } from './test/token-file';

const src = fileURLToPath(new URL('.', import.meta.url));
const both: Theme[] = ['light', 'dark'];
const block = themes;

// A small seeded generator, so that a failure repeats.
function randomColours(count: number, seed: number): string[] {
  let state = seed;
  return Array.from({ length: count }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return `#${(state >>> 8).toString(16).padStart(6, '0')}`;
  });
}

describe('contrast()', () => {
  it('gives 21 for black on white, in either order', () => {
    expect(contrast(colours.black, colours.white)).toBeCloseTo(21, 5);
    expect(contrast(colours.white, colours.black)).toBeCloseTo(21, 5);
  });
  it('gives about 4.54 for the known grey on white', () => {
    expect(contrast(colours.grey, colours.white)).toBeCloseTo(4.54, 2);
  });
  it('gives 1 for equal colours', () => {
    for (const c of colours.hard) expect(contrast(c, c)).toBe(1);
  });
});

describe('the brand colour', () => {
  const grounds = ['background', 'frame', 'card', 'surface-raised', 'chosen'];
  const all: [string, string][] = [
    ...Object.entries(colours.brands),
    ...[...colours.hard, ...randomColours(200, 7)].map((c): [string, string] => ['any', c]),
  ];

  it.each(all)('%s %s is read, and its thin shapes are seen, in both themes', (_, colour) => {
    const brand = brandTokens(colour);
    for (const theme of both) {
      const values = brand[theme];
      for (const value of Object.values(values)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
      const word = values['--color-primary-text'];
      const other = word === colours.ink ? colours.white : colours.ink;
      expect([colours.ink, colours.white]).toContain(word);
      const primary = values['--color-primary'];
      // The better of the two words.
      expect(contrast(word, primary)).toBeGreaterThanOrEqual(contrast(other, primary));
      for (const state of ['', '-hover', '-pressed'] as const) {
        const ground = values[`--color-primary${state}`];
        expect(contrast(word, ground), state).toBeGreaterThanOrEqual(4.5);
      }
      for (const ground of grounds) {
        const thin = values['--color-primary-on-surface'];
        expect(
          contrast(thin, block[theme][`--color-${ground}`]!),
          `${theme} ${ground}`,
        ).toBeGreaterThanOrEqual(3);
      }
      // What is under the pointer and what is pressed are seen to change.
      const [hover, pressed] = [values['--color-primary-hover'], values['--color-primary-pressed']];
      expect(contrast(primary, hover)).toBeGreaterThanOrEqual(1.05);
      expect(contrast(primary, pressed)).toBeGreaterThanOrEqual(1.05);
      expect(contrast(hover, pressed)).toBeGreaterThanOrEqual(1.05);
    }
  });

  it('keeps the colour itself where ink or white is read on it', () => {
    for (const colour of Object.values(colours.brands)) {
      const read = [colours.ink, colours.white].some((word) => contrast(word, colour) >= 4.5);
      for (const theme of both) {
        const primary = brandTokens(colour)[theme]['--color-primary'];
        // The default has a value of its own in dark (tokens.css).
        if (colour === colours.fallback && theme === 'dark') continue;
        if (read) expect(primary).toBe(colour);
        else expect(primary).not.toBe(colour);
      }
    }
  });

  it('has a colour on which neither word is read, and moves it as little as it can', () => {
    const grey = colours.brands['the grey that neither word is read on'];
    expect(contrast(colours.ink, grey)).toBeLessThan(4.5);
    expect(contrast(colours.white, grey)).toBeLessThan(4.5);
    const moved = brandTokens(grey).light['--color-primary'];
    expect(contrast(moved, grey)).toBeLessThan(1.25);
  });

  it('white on a dark colour, ink on a light one, also where both are read', () => {
    const word = (colour: string) => brandTokens(colour).dark['--color-primary-text'];
    expect(word(colours.black)).toBe(colours.white);
    expect(word(colours.brands['the old petrol'])).toBe(colours.white);
    expect(word(colours.brands['pale yellow'])).toBe(colours.ink);
    expect(word(colours.white)).toBe(colours.ink);
  });

  it.each(colours.invalid)('falls back to the default for the invalid value %j', (value) => {
    expect(brandTokens(value)).toEqual(brandTokens(colours.fallback));
    expect(brandTokens(value).light['--color-primary']).toBe(colours.fallback);
  });

  it('gives the default as tokens.css has it, in small and capital letters', () => {
    for (const theme of both) {
      expect(block[theme]).toMatchObject(brandTokens('')[theme]);
      expect(block[theme]).toMatchObject(brandTokens(colours.fallback.toUpperCase())[theme]);
    }
  });

  it('a colour close to the default gets shades close to its own', () => {
    // So that the rule and the values of the design are the same thing, not two.
    const near = brandTokens(colours.near);
    for (const theme of both) {
      for (const [name, value] of Object.entries(near[theme])) {
        // The rule moves the thin shape as little as it can, the design a little more.
        const most = name.endsWith('on-surface') ? 1.3 : 1.08;
        expect(contrast(value, block[theme][name]!), `${theme} ${name}`).toBeLessThan(most);
      }
    }
  });

  it('changes the five shades of the main colour and nothing else', () => {
    for (const theme of both) {
      expect(Object.keys(brandTokens(colours.black)[theme]).sort()).toEqual(
        Object.keys(block[theme])
          .filter((name) => name.startsWith('--color-primary'))
          .sort(),
      );
    }
  });

  afterEach(() => vi.unstubAllGlobals());

  it('applyBrand() writes both themes into one sheet, keeps other sheets, and makes no style element', () => {
    const other = {};
    const page = { adoptedStyleSheets: [other] };
    let css = '';
    vi.stubGlobal('document', page); // has no createElement: a style element would throw
    vi.stubGlobal(
      'CSSStyleSheet',
      class {
        replaceSync(text: string) {
          css = text;
        }
      },
    );
    applyBrand(colours.black);
    applyBrand(colours.hard[2]!);
    expect(page.adoptedStyleSheets).toHaveLength(2);
    expect(page.adoptedStyleSheets[0]).toBe(other);
    for (const theme of both) {
      for (const [name, value] of Object.entries(brandTokens(colours.hard[2]!)[theme])) {
        expect(css).toContain(`${name}:${value}`);
      }
    }
    expect(css).toContain('[data-theme="dark"]{');
  });
});

describe('the themes', () => {
  it('both themes define the same tokens', () => {
    expect(Object.keys(block.dark).sort()).toEqual(Object.keys(block.light).sort());
  });
  it('gives larger controls to a touch screen and a narrow one, in the compact density too', () => {
    expect(tokens).toMatch(
      /@media \(pointer: coarse\), \(max-width: 47\.5rem\) \{\s*:root,\s*\[data-density='compact'\] \{\s*--control-height: 44/,
    );
  });
  it('reads at 13 in the console, and there a button and a field do not fill a wide row', () => {
    expect(tokens).toMatch(/\[data-density='compact'\] body \{\s*font-size: var\(--text-body\)/);
    expect(tokens).toMatch(
      /\[data-density='compact'\] \[data-ui='button'\] \{\s*width: fit-content/,
    );
    expect(tokens).toMatch(/\[data-density='compact'\] \[data-ui='field'\] \{\s*max-width/);
  });
  it('has the scales of space, type, radius, shadow, motion and density', () => {
    for (const line of scales) expect(tokens).toContain(line);
  });
});

describe('the built style sheet', () => {
  let css = '';
  beforeAll(async () => {
    const result = await build({
      configFile: false,
      root: `${src}..`,
      logLevel: 'silent',
      plugins: [tailwindcss()],
      build: {
        write: false,
        assetsInlineLimit: 0,
        rollupOptions: { input: `${src}tokens.css` },
      },
    });
    for (const out of [result].flat()) {
      if (!('output' in out)) continue;
      for (const file of out.output) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) css += String(file.source);
      }
    }
  }, 60_000);

  it.each(both)('renders a sample in the %s theme with a rule for every class', (theme) => {
    const html = renderToStaticMarkup(<ThemeSample theme={theme} />);
    expect(html).toContain(`data-theme="${theme}"`);
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(' '));
    for (const name of new Set(classes)) {
      expect(css, name).toContain(`.${name.replace(':', '\\:')}`);
    }
  });

  it('maps Tailwind names to the tokens and to nothing else', () => {
    expect(css).toMatch(/\.bg-primary\{background-color:var\(--color-primary\)\}/);
    expect(css).not.toContain('.bg-red-500');
  });

  it('asks for fonts and imports from its own origin only', () => {
    expect(css.match(/@font-face/g)).toHaveLength(9);
    expect(css).not.toContain('@import');
    const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]!);
    expect(urls).toHaveLength(9);
    for (const url of urls) expect(url).toMatch(/^\/assets\/[\w.-]+\.woff2$/);
  });

  it('names no other origin in the source', () => {
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
      (f) => /\.(css|tsx?)$/.test(f) && !f.includes('.test.'),
    );
    for (const file of files) {
      const text = readFileSync(`${src}${file}`, 'utf8');
      for (const m of text.matchAll(/@import\s+(?:url\()?['"]([^'"]+)/g)) {
        expect(['tailwindcss', 'sonner/dist/styles.css'], file).toContain(m[1]);
      }
      if (!file.endsWith('.css')) continue;
      for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)/g)) {
        expect(m[1], file).toMatch(/^\.\/fonts\//);
      }
    }
  });
});
