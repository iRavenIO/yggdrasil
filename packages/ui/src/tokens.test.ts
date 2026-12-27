// tokens.css against the design: its tokens.json. A value that differs here is changed
// in the design first, for every product.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { common, css, themes } from './test/token-file';
import type { Theme } from './theme';

const design = (file: string) =>
  readFileSync(fileURLToPath(new URL(`../../../design/iraven/${file}`, import.meta.url)), 'utf8');

interface Design {
  colour: { odin: Record<Theme, Record<string, string>> };
  kind: Record<string, Record<Theme, { ground: string; word: string }>>;
  ink: string;
  space: Record<string, number>;
  radius: Record<string, number>;
  size: Record<string, number>;
  motion: Record<string, number>;
  type: Record<string, { font: string; size: number; line: number; weight: number }>;
  font: Record<string, string>;
}
const json = JSON.parse(design('tokens/tokens.json')) as Design;

/** One way to write a value: small letters, no space, no quotes. */
const plain = (value: string | undefined) => value?.toLowerCase().replace(/[\s'"]/g, '');

// The name here for each colour of the design.
const named: Record<string, string> = {
  ground: 'background',
  side: 'frame',
  card: 'card',
  raised: 'surface-raised',
  field: 'field',
  line: 'border',
  'line-strong': 'line-control',
  text: 'text',
  'text-2': 'text-muted',
  'text-3': 'text-3',
  link: 'link',
  chosen: 'chosen',
  'data-1': 'data-1',
  'data-2': 'data-2',
  'data-3': 'data-3',
  'data-4': 'data-4',
  accent: 'primary',
  'accent-hover': 'primary-hover',
  'accent-press': 'primary-pressed',
  'on-accent': 'primary-text',
  mark: 'primary-on-surface',
  focus: 'focus',
  good: 'success',
  warn: 'warning',
  bad: 'danger',
  info: 'info',
  'good-ground': 'success-subtle',
  'warn-ground': 'warning-subtle',
  'bad-ground': 'danger-subtle',
  'info-ground': 'info-subtle',
  quiet: 'quiet',
  'quiet-hover': 'quiet-hover',
  'quiet-press': 'quiet-pressed',
  well: 'well',
  scrim: 'scrim',
};

// What the console changes of the design:
// "chosen" of the dark theme was not to be told from an idle control, and the veils were grey beside
// surfaces that are green.
const reviewed: Record<Theme, Record<string, string>> = {
  light: {
    quiet: 'rgba(72, 105, 89, 0.06)',
    'quiet-hover': 'rgba(72, 105, 89, 0.1)',
    'quiet-press': 'rgba(72, 105, 89, 0.18)',
    well: 'rgba(72, 105, 89, 0.06)',
  },
  dark: {
    chosen: '#2c3a35',
    quiet: 'rgba(120, 170, 150, 0.05)',
    'quiet-hover': 'rgba(120, 170, 150, 0.07)',
    'quiet-press': 'rgba(120, 170, 150, 0.12)',
    well: '#121817',
  },
};

describe.each(['light', 'dark'] as const)('the colours of the %s theme', (theme) => {
  const given = json.colour.odin[theme];

  it.each(Object.entries(named))('%s of the design is --color-%s', (from, to) => {
    expect(given[from]).toBeTruthy();
    expect(plain(themes[theme][`--color-${to}`])).toBe(plain(reviewed[theme][from] ?? given[from]));
  });

  it('the six kinds, each with its ground and its word', () => {
    expect(Object.keys(json.kind)).toHaveLength(6);
    for (const [kind, values] of Object.entries(json.kind)) {
      expect(themes[theme][`--color-kind-${kind}`], kind).toBe(values[theme].ground);
      expect(themes[theme][`--color-kind-${kind}-word`], kind).toBe(values[theme].word);
    }
    const ours = Object.keys(themes[theme]).filter((name) => name.startsWith('--color-kind-'));
    expect(ours).toHaveLength(12);
  });

  it('no colour of the design is left out', () => {
    expect(Object.keys(given).sort()).toEqual(Object.keys(named).sort());
  });
});

it('the menu of a narrow window closes at the width at which the sidebar comes', () => {
  const menu = readFileSync(
    fileURLToPath(new URL('./app-shell/NavMenu.tsx', import.meta.url)),
    'utf8',
  );
  const width = /--breakpoint-md: ([^;]+);/.exec(css)![1];
  expect(menu).toContain(`(min-width: ${width})`);
});

describe('what both themes share', () => {
  it('ink', () => expect(common['--color-ink']).toBe(json.ink.toLowerCase()));

  it('spaces, radii and sizes', () => {
    for (const [name, value] of Object.entries({ ...json.space, ...json.radius })) {
      expect(common[`--${name}`], name).toBe(`${value}px`);
    }
    expect(common['--width-sidebar']).toBe(`${json.size['sidebar']}px`);
    expect(common['--width-rail']).toBe(`${json.size['rail']}px`);
    expect(common['--width-read']).toBe(`${json.size['read']}px`);
  });

  it('the durations', () => {
    for (const [name, value] of Object.entries(json.motion)) {
      expect(common[`--motion-${name}`], name).toBe(`${value}ms`);
    }
  });

  it('the type: page, dialog, lead, body, small and code', () => {
    for (const name of ['page', 'dialog', 'lead', 'body', 'small', 'code']) {
      // The design has 13 here, which cannot be told from 12 by eye.
      const { size, line } = name === 'body' ? { size: 14, line: 20 } : json.type[name]!;
      expect(common[`--text-${name}`], name).toBe(`${size}px`);
      expect(common[`--text-${name}--line-height`], name).toBe(`${line}px`);
    }
  });

  it('no text is smaller than 12', () => {
    const sizes = Object.entries(common).filter(([name]) => /^--text-[a-z]+$/.test(name));
    expect(sizes.length).toBeGreaterThan(6);
    for (const [name, value] of sizes) expect(parseInt(value), name).toBeGreaterThanOrEqual(12);
  });

  it('the fonts', () => {
    expect(plain(common['--font-sans'])).toBe(plain(json.font['text']));
    expect(plain(common['--font-display'])).toBe(plain(json.font['display']));
    expect(plain(common['--font-mono'])).toBe(plain(json.font['mono']));
  });

  it('the two shadows, which stand in tokens.css of the design only', () => {
    for (const name of ['--shadow-dialog', '--shadow-menu']) {
      const value = new RegExp(`${name}:([^;}]+)`).exec(design('tokens/tokens.css'))?.[1];
      expect(plain(common[name])).toBe(plain(value));
    }
  });
});
