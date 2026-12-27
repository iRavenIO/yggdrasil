/// <reference types="vite/client" />
// The themes and the brand colour. Values are read from tokens.css, the one place that holds them.
import tokens from './tokens.css?raw';

export type Theme = 'light' | 'dark';

export interface BrandTokens {
  '--color-primary': string;
  '--color-primary-text': string;
  '--color-primary-hover': string;
  '--color-primary-pressed': string;
  '--color-primary-on-surface': string;
}

type Triple = [number, number, number];

const selectors: Record<Theme, RegExp> = {
  light: /^:root,\s*\[data-theme=['"]light['"]\]\s*\{([^}]*)\}/m,
  dark: /^\[data-theme=['"]dark['"]\]\s*\{([^}]*)\}/m,
};

function token(theme: Theme, name: string): string {
  const block = selectors[theme].exec(tokens)?.[1] ?? '';
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
  if (!value) throw new Error(`tokens.css has no ${name} in the ${theme} theme`);
  return value;
}

const channels = (hex: string): Triple =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Triple;

// Channels outside 0 to 1 (a colour that sRGB cannot show) are clipped.
const toHex = (rgb: Triple): string =>
  '#' +
  rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// Relative luminance as WCAG 2.2 defines it.
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map(linear) as Triple;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2 contrast ratio of two colours written as #rrggbb. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

// OKLab, with the matrices of its author, Björn Ottosson.
function toLab(hex: string): Triple {
  const [r, g, b] = channels(hex).map(linear) as Triple;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromLab([L, a, b]: Triple): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return toHex([
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]);
}

// Moving the lightness keeps a and b, so the chroma and the hue of OKLCH stay as they are.
function shift(hex: string, by: number): string {
  const [L, a, b] = toLab(hex);
  return fromLab([Math.min(1, Math.max(0, L + by)), a, b]);
}

// The first colour, in steps of 0.02 of lightness from the given one, that passes.
function step(hex: string, direction: 1 | -1, passes: (colour: string) => boolean): string {
  let colour = hex;
  for (let k = 1; !passes(colour) && k <= 50; k += 1) colour = shift(hex, direction * 0.02 * k);
  return colour;
}

// The first of the colours moved by these steps that passes and is not one of `taken`.
function moved(
  hex: string,
  steps: number[],
  taken: string[],
  passes: (colour: string) => boolean,
): string {
  const seen = (colour: string) => taken.every((one) => contrast(one, colour) >= 1.05);
  const colours = steps.map((by) => shift(hex, by)).filter(passes);
  return colours.find(seen) ?? colours[0] ?? hex;
}

const least = { text: 4.5, shape: 3 };
/**
 * The brand tokens of both themes. A value that is not #rrggbb gives the default colour.
 * The word on the colour is ink or white, whichever is read better; the colour itself is moved only
 * where neither is read. The default has the shades that the design gives it in tokens.css.
 */
export function brandTokens(hex: string): Record<Theme, BrandTokens> {
  const standard = token('light', '--color-primary');
  const colour = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : standard;
  const words = [token('light', '--color-primary-text'), toHex([1, 1, 1])] as const;
  const best = (c: string) =>
    contrast(words[0], c) >= contrast(words[1], c) ? words[0] : words[1];
  const read = (c: string) => contrast(best(c), c) >= least.text;

  // Darker or lighter, whichever is nearer.
  const near = Array.from({ length: 50 }, (_, k) => [-0.01 * (k + 1), 0.01 * (k + 1)]).flat();
  const primary = read(colour)
    ? colour
    : (near.map((by) => shift(colour, by)).find(read) ?? colour);
  const text = best(primary);

  const of = (theme: Theme): BrandTokens => {
    const own = (name: keyof BrandTokens) => token(theme, name);
    if (colour === standard) {
      return {
        '--color-primary': own('--color-primary'),
        '--color-primary-text': own('--color-primary-text'),
        '--color-primary-hover': own('--color-primary-hover'),
        '--color-primary-pressed': own('--color-primary-pressed'),
        '--color-primary-on-surface': own('--color-primary-on-surface'),
      };
    }
    // A shade is as far from the colour as the design's is from the default; where the word would not
    // be read on it, or nothing is left in that direction, it goes the other way.
    const shade = (name: '--color-primary-hover' | '--color-primary-pressed', taken: string[]) => {
      const by = toLab(own(name))[0] - toLab(own('--color-primary'))[0];
      const passes = (c: string) => best(c) === text && contrast(text, c) >= least.text;
      return moved(
        primary,
        [1, 2, 3, 4, 5, 6].flatMap((k) => [k * by, -k * by]),
        [primary, ...taken],
        passes,
      );
    };
    const hover = shade('--color-primary-hover', []);
    const background = token(theme, '--color-background');
    const grounds = ['background', 'frame', 'card', 'surface-raised', 'chosen'].map((name) =>
      token(theme, `--color-${name}`),
    );
    return {
      '--color-primary': primary,
      '--color-primary-text': text,
      '--color-primary-hover': hover,
      '--color-primary-pressed': shade('--color-primary-pressed', [hover]),
      '--color-primary-on-surface': step(colour, toLab(background)[0] > 0.5 ? -1 : 1, (c) =>
        grounds.every((ground) => contrast(c, ground) >= least.shape),
      ),
    };
  };
  return { light: of('light'), dark: of('dark') };
}

let sheet: CSSStyleSheet | undefined;

/**
 * Sets the brand colour of the whole document, in both themes. The sheet is made by the program: the
 * console's content security policy refuses a style element, and allows this.
 */
export function applyBrand(hex: string): void {
  const brand = brandTokens(hex);
  const rule = (selector: string, values: BrandTokens) =>
    `${selector}{${Object.entries(values)
      .map(([name, value]) => `${name}:${value}`)
      .join(';')}}`;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.replaceSync(
    rule(':root,[data-theme="light"]', brand.light) + rule('[data-theme="dark"]', brand.dark),
  );
}
