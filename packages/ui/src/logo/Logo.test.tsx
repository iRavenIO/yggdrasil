// @vitest-environment jsdom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { common, themes } from '../test/token-file';
import { Logo } from './Logo';

const design = (name: string) =>
  readFileSync(join(import.meta.dirname, `../../../../design/iraven/logo/${name}.svg`), 'utf8');
const lines = (svg: string) =>
  [...svg.matchAll(/<path [^>]*>/g)].map(([path]) => ({
    d: / d="([^"]+)"/.exec(path)![1],
    at: / transform="([^"]+)"/.exec(path)?.[1] ?? null,
  }));
const drawn = (container: HTMLElement) =>
  [...container.querySelectorAll('path')].map((path) => ({
    d: path.getAttribute('d'),
    at: path.getAttribute('transform'),
  }));

describe("Odin's logo", () => {
  it.each(['ink', 'white'])('has the lines of the design, for %s', (kind) => {
    const full = render(<Logo shape="full" />);
    expect(drawn(full.container)).toEqual(lines(design(`odin-${kind}`)));
    const raven = render(<Logo />);
    expect(drawn(raven.container)).toEqual(lines(design(`raven-${kind}`)));
  });

  it('has the thicker line of the small drawing when it is small', () => {
    const small = readFileSync(
      join(import.meta.dirname, '../../../../design/iraven/icon/odin-small.svg'),
      'utf8',
    );
    const width = (svg: string) => /stroke-width="(\d+)"/.exec(svg)![1];
    expect(width(render(<Logo small />).container.innerHTML)).toBe(width(small));
    expect(width(render(<Logo />).container.innerHTML)).toBe(width(design('raven-ink')));
  });

  it('has the colours of the design: ink on light, white on dark, the beak in both', () => {
    const colours = (kind: string) =>
      new Set([...design(`odin-${kind}`).matchAll(/#\w{6}/g)].map(([c]) => c.toLowerCase()));
    const beak = common['--color-logo-beak'];
    expect(colours('ink')).toEqual(new Set([themes.light['--color-logo-line'], beak]));
    expect(colours('white')).toEqual(new Set([themes.dark['--color-logo-line'], beak]));
  });

  it('is said when it has a label, and hidden when the name stands beside it', () => {
    const { container, rerender } = render(<Logo label="Odin" />);
    expect(screen.getByRole('img', { name: 'Odin' })).toBeTruthy();
    rerender(<Logo />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the logo of the customer', () => {
  const images = (container: HTMLElement) =>
    [...container.querySelectorAll('img')].map((one) => [one.getAttribute('src'), one.className]);

  it('takes the place of the raven, in both themes when there is one', () => {
    const { container } = render(<Logo src="/a.svg" />);
    expect(container.querySelector('svg')).toBeNull();
    expect(images(container)).toHaveLength(1);
    expect(images(container)[0]![1]).not.toContain('--only-');
  });

  it('has one for each theme when there are two', () => {
    const { container } = render(<Logo src="/a.svg" srcDark="/b.svg" />);
    const [light, dark] = images(container);
    expect(light).toEqual(['/a.svg', expect.stringContaining('--only-light')]);
    expect(dark).toEqual(['/b.svg', expect.stringContaining('--only-dark')]);
    expect(themes.light).toMatchObject({ '--only-light': 'block', '--only-dark': 'none' });
    expect(themes.dark).toMatchObject({ '--only-light': 'none', '--only-dark': 'block' });
  });
});
