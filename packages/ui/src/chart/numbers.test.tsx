// @vitest-environment jsdom
// Numbers that a chart must not draw or write wrong: none, one, unknown, very large and very small.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { BarChart } from '../bar-chart/BarChart';
import { LineChart } from '../line-chart/LineChart';
import { Sparkline } from '../sparkline/Sparkline';
import { StackedBar } from '../stacked-bar/StackedBar';
import { heightsOf, shortNumber } from './plot';
import { plain } from './parts';

const one = [{ key: 'a', name: 'A' }];
const of = (...values: (number | null | undefined)[]) =>
  values.map((value, at) => ({
    label: `p${at}`,
    values: value === undefined ? {} : { a: value },
  }));
const cells = () => screen.getAllByRole('cell').map((cell) => cell.textContent);
const bars = () =>
  [...document.querySelectorAll('[data-bar]')].map((bar) => Number(bar.getAttribute('height')));
const ticks = () => [...document.querySelectorAll('[data-tick="y"]')].map((t) => t.textContent);
const noNaN = () =>
  expect(document.querySelector('svg[data-chart]')!.outerHTML).not.toMatch(/NaN|Infinity/);

describe('no number', () => {
  test.each([
    ['no place', []],
    ['no value that is known', of(null, undefined, Number.NaN)],
  ])('%s: says so and draws nothing', (_, data) => {
    render(<LineChart title="t" series={one} data={data} />);
    expect(screen.getByText('No data')).toBeTruthy();
    expect(document.querySelector('svg[data-chart]')).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
  });

  test('zeros are numbers: the axis stands with its zero', () => {
    render(<BarChart title="t" series={one} data={of(0, 0)} />);
    expect(ticks()).toContain('0');
    noNaN();
  });

  test('a line stops where a value is not known, and the table says it', () => {
    render(<LineChart title="t" series={one} data={of(4, 5, null, 6, undefined, 7)} />);
    const path = document.querySelector('[data-line]')!.getAttribute('d')!;
    expect(path.match(/M/g)).toHaveLength(3);
    // A point alone between two gaps has no line, so its marker is always there.
    expect(document.querySelectorAll('[data-chart] [data-marker]')).toHaveLength(4);
    expect(cells()).toEqual(['4', '5', 'No value', '6', 'No value', '7']);
    noNaN();
  });

  test('a bar that is not known is absent, and is not said to be 0', () => {
    render(<StackedBar title="t" series={one} data={of(4, null)} labels={{ none: 'unbekannt' }} />);
    expect(bars()).toHaveLength(1);
    expect(cells()).toEqual(['4', 'unbekannt']);
  });
});

test('one point is a point on a line, a bar, and a dot in a sparkline', () => {
  const view = render(<LineChart title="t" series={one} data={of(3)} />);
  expect(document.querySelectorAll('[data-chart] [data-marker]')).toHaveLength(1);
  noNaN();
  view.rerender(<BarChart title="t" series={one} data={of(3)} />);
  expect(bars()[0]).toBeGreaterThan(100);
  view.rerender(<Sparkline title="t" data={[{ label: 'a', value: 3 }]} />);
  expect(document.querySelectorAll('[data-chart] [data-dot]')).toHaveLength(1);
  noNaN();
});

describe('large and small', () => {
  test('a very small bar beside a very large one is still seen', () => {
    render(<BarChart title="t" series={one} data={of(1, 9_000_000_000_000)} />);
    expect(bars()[0]).toBeGreaterThanOrEqual(2);
  });

  test('a stack stays as high as its sum when a small part is made to be seen', () => {
    const heights = heightsOf([1_000_000, 1, 0], (value) => value / 10_000);
    expect(heights[1]).toBe(2);
    expect(heights[2]).toBe(0);
    expect(heights[0]! + heights[1]!).toBeCloseTo(100.0001);
  });

  test('the axis writes them short, each figure once, and the table in full', () => {
    render(<LineChart title="t" series={one} data={of(0, 2_500_000_000_000)} />);
    expect(cells()).toContain('2,500,000,000,000');
    for (const tick of ticks()) expect(tick!.length).toBeLessThan(8);
    expect(new Set(ticks()).size).toBe(ticks().length);
    noNaN();
  });

  test.each([1e-9, 5e-324, 1e300, Number.MAX_VALUE, -1e300])(
    '%d draws and is not written as 0',
    (value) => {
      render(<StackedBar title="t" series={one} data={of(value, value)} />);
      noNaN();
      expect(cells()[0]).not.toMatch(/^-?0$/);
      for (const tick of ticks()) expect(tick!.length).toBeLessThan(12);
    },
  );

  test.each([
    ['LineChart', LineChart],
    ['BarChart', BarChart],
    ['StackedBar', StackedBar],
  ] as const)('%s: what has no end is drawn at the edge', (_, Chart) => {
    render(<Chart title="t" series={one} data={of(1, Infinity, -Infinity)} />);
    noNaN();
    expect(ticks().length).toBeGreaterThan(1);
    expect(cells()).toEqual(['1', '∞', '-∞']);
  });

  test('a figure that a format writes twice is wrong for one of them, so neither stands', () => {
    render(
      <LineChart
        title="t"
        series={one}
        data={of(0, 80)}
        format={(n) => (n ? '<$0.0001' : '$0.00')}
      />,
    );
    expect(ticks()).toEqual(['$0.00']);
  });

  test('counts have no broken figures on the axis', () => {
    render(<BarChart title="t" series={one} data={of(1, 0)} />);
    expect(ticks()).toEqual(['0', '1']);
  });

  test('below zero, bars hang from the zero line', () => {
    render(<StackedBar title="t" series={one} data={of(-5, 5)} />);
    const [low, high] = [...document.querySelectorAll('[data-bar]')];
    expect(Number(low!.getAttribute('y'))).toBeCloseTo(
      Number(high!.getAttribute('y')) + Number(high!.getAttribute('height')),
    );
    expect(ticks()).toContain('0');
  });

  test('numbers in words', () => {
    expect(plain(0.000012)).toBe('0.000012');
    expect(plain(1234.5)).toBe('1,234.5');
    expect(shortNumber(1250)).toBe('1,250');
    expect(shortNumber(1_250_000)).toBe('1.25M');
    expect(shortNumber(0)).toBe('0');
  });
});

describe('many series', () => {
  const twenty = Array.from({ length: 20 }, (_, at) => ({ key: `s${at}`, name: `Series ${at}` }));
  const point = {
    label: 'p',
    values: Object.fromEntries(twenty.map(({ key }, at) => [key, at + 1])),
  };

  test('a stack draws the largest three and the sum of the others; its table has all', () => {
    render(<StackedBar title="t" series={twenty} data={[point]} />);
    expect(document.querySelectorAll('[data-bar]')).toHaveLength(4);
    const legend = [...document.querySelectorAll('[data-legend] li')].map((li) => li.textContent);
    expect(legend).toHaveLength(4);
    expect(legend).toContain('Series 19');
    expect(legend).not.toContain('Series 0');
    expect(legend.at(-1)).toBe('17 others');
    // 1 + 2 + ... + 17
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('17 others 153');
    expect(within(screen.getByRole('table')).getAllByRole('cell')).toHaveLength(20);
  });

  test('lines cannot be added up: all are drawn, and no two look the same', () => {
    render(<LineChart title="t" series={twenty} data={[point, point]} />);
    const looks = [...document.querySelectorAll('[data-line]')].map(
      (line) => `${line.getAttribute('class')} ${line.getAttribute('stroke-dasharray')}`,
    );
    expect(new Set(looks).size).toBe(20);
  });
});

test('many places thin out their names and keep the bars inside the plot', () => {
  const data = Array.from({ length: 744 }, (_, at) => ({
    label: `2026-03-01T${at}`,
    values: { a: 1 },
  }));
  render(<BarChart title="t" series={one} data={data} />);
  expect(document.querySelectorAll('[data-bar]')).toHaveLength(744);
  const names = document.querySelectorAll('[data-tick="x"]').length;
  expect(names).toBeGreaterThan(1);
  expect(names).toBeLessThan(8);
});

test('loading keeps the height of the plot, so that nothing moves when it comes', () => {
  render(<BarChart title="t" series={one} data={[]} loading />);
  expect(screen.getByRole('status').className).toContain('min-h-(--height-list)');
});
