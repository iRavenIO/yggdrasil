// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { BarChart } from '../bar-chart/BarChart';
import { LineChart } from '../line-chart/LineChart';
import { Sparkline } from '../sparkline/Sparkline';
import { StackedBar } from '../stacked-bar/StackedBar';

const series = [
  { key: 'calls', name: 'Calls' },
  { key: 'errors', name: 'Errors' },
];
const points = [
  { label: 'Monday', values: { calls: 1200, errors: 2 } },
  { label: 'Tuesday', values: { calls: 18, errors: 1 } },
];
const slices = [
  { label: 'Calls', value: 1200 },
  { label: 'Errors', value: 2 },
];
const title = 'Traffic';

const charts = [
  ['LineChart', <LineChart title={title} series={series} data={points} />],
  ['BarChart', <BarChart title={title} series={series} data={points} />],
  ['StackedBar', <StackedBar title={title} series={series} data={points} />],
  ['Sparkline', <Sparkline title={title} data={slices} />],
] as const;

describe.each(charts)('%s', (name, chart) => {
  it('draws the fixture and names its series to a screen reader through a table', async () => {
    render(chart);
    expect(document.querySelector('svg[data-chart]')).not.toBeNull();
    const table = screen.getByRole('table', { name: title });
    for (const one of ['Calls', 'Errors']) {
      const role = name === 'Sparkline' ? 'rowheader' : 'columnheader';
      expect(within(table).getByRole(role, { name: one })).toBeTruthy();
    }
    expect(within(table).getByRole('cell', { name: (1200).toLocaleString() })).toBeTruthy();
    expect(table.closest('[aria-hidden]')).toBeNull();
    const result = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});

const distinct = (selector: string, attribute: string) =>
  new Set(
    [...document.querySelectorAll(selector)].map((e) => e.getAttribute(attribute)).filter(Boolean),
  ).size;

describe('series are not told apart by colour alone', () => {
  it('lines differ by their dashes and markers', () => {
    render(<LineChart title={title} series={series} data={points} />);
    expect(distinct('[data-line]', 'stroke-dasharray')).toBe(2);
    expect(distinct('[data-chart] [data-marker]', 'data-marker')).toBe(2);
  });

  it.each([
    ['bars', <BarChart title={title} series={series} data={points} />, '[data-bar]'],
    ['stacks', <StackedBar title={title} series={series} data={points} />, '[data-bar]'],
  ])('%s are flat, each in a colour of its own', (_, chart, shape) => {
    render(chart);
    expect(distinct(shape, 'fill')).toBe(2);
    expect(distinct('[data-chart] [data-hatch]', 'data-hatch')).toBe(1);
    expect(distinct('[data-chart] [data-hatch] rect', 'class')).toBe(2);
  });
});

it('gives a toned series its tone in the pattern, so the legend matches and hatching stays', () => {
  const { container } = render(
    <StackedBar
      title="Calls"
      series={[
        { key: 'calls', name: 'Calls', tone: 'quiet' },
        { key: 'refused', name: 'Refused', tone: 'danger' },
      ]}
      data={[{ label: 'a', values: { calls: 2, refused: 1 } }]}
    />,
  );
  const grounds = [...container.querySelectorAll('ul pattern[data-hatch="1"] rect')];
  expect(grounds.length).toBeGreaterThan(0);
  for (const ground of grounds) expect(ground.getAttribute('class')).toBe('fill-danger');
  expect(container.querySelector('pattern[data-hatch="0"] rect')!.getAttribute('class')).toBe(
    'fill-data-1',
  );
});

it('gives the red of what failed only to a series that says so', () => {
  const many = Array.from({ length: 16 }, (_, at) => ({ key: `${at}`, name: `${at}` }));
  const { container } = render(
    <BarChart title="Calls" series={many} data={[{ label: 'a', values: { 0: 1 } }]} />,
  );
  const classes = [...container.querySelectorAll('ul pattern rect')].map((one) =>
    one.getAttribute('class'),
  );
  expect(classes[0]).toBe('fill-data-1');
  expect(classes).not.toContain('fill-danger');
});

it('stacks the bars of a StackedBar and sets those of a BarChart side by side', () => {
  const places = () => distinct('[data-bar]', 'x');
  const stacked = render(<StackedBar title={title} series={series} data={points} />);
  expect(places()).toBe(2);
  stacked.unmount();
  render(<BarChart title={title} series={series} data={points} />);
  expect(places()).toBe(4);
});

it('writes values as it is told, and has its states', () => {
  const shown = { title, series: [series[0]!], data: points };
  const view = render(<BarChart {...shown} format={(n) => `$${n}`} />);
  expect(screen.getByRole('cell', { name: '$1200' })).toBeTruthy();
  view.rerender(<BarChart {...shown} loading />);
  expect(screen.getByRole('status').textContent).toBe('Loading');
  view.rerender(<BarChart {...shown} data={[]} />);
  expect(screen.getByText('No data')).toBeTruthy();
  view.rerender(<BarChart {...shown} error={{ code: 'internal', message: 'No.' }} />);
  expect(screen.getByRole('alert').textContent).toContain('internal');
});

describe('marks', () => {
  const marks = [
    { at: 'Monday', words: 'Ines Duarte made a key' },
    { at: 'Tuesday', words: 'Somebody changed a name' },
  ];

  it('says their words on lines of their own above the bars, never over them', () => {
    render(<StackedBar title={title} series={series} data={points} marks={marks} />);
    const list = screen.getByRole('list', { name: 'Marks' });
    const drawn = document.querySelector('svg[data-chart]')!;
    expect(list.compareDocumentPosition(drawn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.className).not.toContain('sr-only');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((one) => one.textContent),
    ).toEqual(['1Monday Ines Duarte made a key', '2Tuesday Somebody changed a name']);
    // Only the number stands in the drawing.
    expect([...drawn.querySelectorAll('[data-mark]')].map((one) => one.textContent)).toEqual([
      '1',
      '2',
    ]);
    expect(drawn.textContent).not.toContain('Ines');
  });

  it('puts the numbers of close marks on lines of their own', () => {
    const hours = Array.from({ length: 24 }, (_, at) => ({ label: `${at}`, values: { calls: 1 } }));
    const close = ['3', '4', '20'].map((at) => ({ at, words: 'A change' }));
    render(<StackedBar title={title} series={series} data={hours} marks={close} />);
    const lines = [...document.querySelectorAll('[data-mark]')].map((one) => one.getAttribute('y'));
    expect(lines[0]).not.toBe(lines[1]);
    expect(lines[0]).toBe(lines[2]);
  });
});
