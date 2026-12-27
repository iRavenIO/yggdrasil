// tokens.css as the tests read it.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Theme } from '../theme';

export const css = readFileSync(join(import.meta.dirname, '../tokens.css'), 'utf8');

const pairs = (block: string) =>
  Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]));
const block = (from: string) => {
  const start = css.indexOf(`\n${from} {`);
  return pairs(css.slice(start, css.indexOf('\n}', start)));
};

/** The values that a theme sets. */
export const themes: Record<Theme, Record<string, string>> = {
  light: block(":root,\n[data-theme='light']"),
  dark: block("[data-theme='dark']"),
};
/** The values that are the same in both. */
export const common = block(':root');

/** What the eye sees of a colour with an alpha, written as rgba(), on a solid ground. */
export function over(rgba: string, ground: string): string {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  const below = [1, 3, 5].map((at) => parseInt(ground.slice(at, at + 2), 16));
  return `#${[r, g, b]
    .map((c, at) =>
      Math.round(c * a + below[at]! * (1 - a))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
