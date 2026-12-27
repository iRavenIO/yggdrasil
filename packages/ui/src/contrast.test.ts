// axe cannot see colours without a browser, so the pairs of text and ground that the design allows
// (DESIGN.md, "Colour") are computed here from tokens.css: text needs 4.5 to 1, a shape that carries
// meaning 3 to 1.
import { describe, expect, it } from 'vitest';

import { control, focusRing } from './classes';
import { over, themes } from './test/token-file';
import { contrast } from './theme';

const grounds = ['background', 'frame', 'card', 'surface-raised', 'field', 'chosen'];
const states = ['success', 'warning', 'danger', 'info'];
const texts = ['text', 'text-muted', 'text-3', 'link', ...states];
const veils = ['quiet', 'quiet-hover', 'quiet-pressed', 'well'];
const kinds = Object.keys(themes.light).filter((name) => /^--color-kind-[a-z]+$/.test(name));

// The values of the design that do not reach 4.5 on a veil (a grey laid over a ground). They stand here
// so that no component uses them, and so that a change of the design is seen.
const notOnVeil: Record<string, string[]> = {
  light: [
    'danger on quiet-pressed over frame',
    'success on quiet-hover over frame',
    'success on quiet-pressed over background',
    'success on quiet-pressed over frame',
    'text-3 on quiet-pressed over background',
    'text-3 on quiet-pressed over frame',
    'warning on quiet-pressed over frame',
  ],
  dark: ['text-3 on quiet-pressed over surface-raised'],
};

describe.each(Object.entries(themes))('the %s theme', (theme, colours) => {
  const colour = (name: string) => colours[`--color-${name}`]!;
  const says = (text: string, ground: string) => ({ pair: `${text} on ${ground}` });
  /** The pairs that are under the least contrast, with their number. */
  const under = (least: number, names: string[], behind: string[]) =>
    names.flatMap((name) =>
      behind
        .map((b) => ({ ...says(name, b), ratio: contrast(colour(name), colour(b)) }))
        .filter(({ ratio }) => ratio < least),
    );

  it.each(texts)('%s is read on every ground', (text) => {
    // The green of light reaches 4.3 on what is chosen. A state stands there on its own ground only.
    const where = text === 'success' ? grounds.filter((one) => one !== 'chosen') : grounds;
    expect(under(4.5, [text], where)).toEqual([]);
  });

  it('the word on the main colour, also under the pointer and pressed', () => {
    expect(under(4.5, ['primary-text'], ['primary', 'primary-hover', 'primary-pressed'])).toEqual(
      [],
    );
  });

  it('text, second text and each state on the grounds of the states', () => {
    const soft = states.map((name) => `${name}-subtle`);
    expect(under(4.5, ['text', 'text-muted', ...states], soft)).toEqual([]);
  });

  it('the word of each kind on its own ground', () => {
    expect(kinds).toHaveLength(6);
    for (const kind of kinds) {
      expect(contrast(colours[`${kind}-word`]!, colours[kind]!), kind).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('text on a veil over each ground, but for the pairs that are named', () => {
    const failed = texts.flatMap((text) =>
      veils.flatMap((veil) =>
        grounds
          .filter((ground) => ground !== 'field' && ground !== 'chosen')
          .filter((ground) => contrast(colour(text), over(colour(veil), colour(ground))) < 4.5)
          .map((ground) => `${text} on ${veil} over ${ground}`),
      ),
    );
    expect(failed.sort()).toEqual([...notOnVeil[theme]!].sort());
  });

  // The colours of the surfaces are near each other. What is chosen is told from each by at least this
  // much, and what is under the pointer by less than what is chosen.
  it('what is chosen, seen on every surface that carries it', () => {
    expect(under(1.15, ['chosen'], ['background', 'card', 'surface-raised'])).toEqual([]);
    expect(contrast(colour('chosen'), colour('card'))).toBeGreaterThanOrEqual(1.35);
    for (const surface of ['background', 'card', 'surface-raised']) {
      const hover = over(colour('quiet-hover'), colour(surface));
      expect(contrast(hover, colour(surface)), surface).toBeLessThan(
        contrast(colour('chosen'), colour(surface)),
      );
    }
  });

  it('a line, seen on the page, on a card and on a raised surface', () => {
    expect(under(1.2, ['border'], ['background', 'card'])).toEqual([]);
    expect(under(1.3, ['line-raised'], ['surface-raised'])).toEqual([]);
  });

  it('thin shapes: the mark, the focus and the states on every ground', () => {
    expect(under(3, ['primary-on-surface', 'focus', ...states], grounds)).toEqual([]);
  });

  it('the edge of a field, which does not stand on what is chosen', () => {
    expect(
      under(
        3,
        ['line-control'],
        grounds.filter((one) => one !== 'chosen'),
      ),
    ).toEqual([]);
  });

  // The two in the middle are too soft to carry a meaning alone: a name or a value stands beside them.
  it('the first and the last colour of a chart, on a card and on the page', () => {
    expect(under(3, ['data-1', 'data-4'], ['card', 'background'])).toEqual([]);
    expect(under(3, ['data-1'], ['chosen'])).toEqual([]);
  });

  it('the line of the logo on every ground', () => {
    expect(under(3, ['logo-line'], grounds)).toEqual([]);
  });

  it('the classes that components share use these names', () => {
    expect(control).toContain(' border-line-control bg-field ');
    expect(focusRing).toContain('outline-focus');
  });
});
