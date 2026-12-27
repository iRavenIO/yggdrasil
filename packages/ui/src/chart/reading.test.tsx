// @vitest-environment jsdom
// A chart is read without seeing it: by the keyboard, by what is said and by its table.
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { BarChart } from '../bar-chart/BarChart';
import { LineChart } from '../line-chart/LineChart';
import { StackedBar } from '../stacked-bar/StackedBar';

const series = [
  { key: 'calls', name: 'Calls' },
  { key: 'errors', name: 'Errors' },
];
const data = ['Mon', 'Tue', 'Wed', 'Thu'].map((label, at) => ({
  label,
  values: { calls: 1000 * (at + 1), errors: at },
}));
const said = () => screen.getByRole('slider').getAttribute('aria-valuetext');
const tip = () => document.querySelector('[data-tooltip]');

test.each([
  ['LineChart', LineChart],
  ['BarChart', BarChart],
  ['StackedBar', StackedBar],
] as const)('%s: the keys move through the places and each value is said', async (_, Chart) => {
  const user = userEvent.setup();
  render(<Chart title="Traffic" series={series} data={data} />);
  const reader = screen.getByRole('slider', { name: 'Traffic' });
  expect(tip()).toBeNull();
  await user.tab();
  expect(document.activeElement).toBe(reader);
  expect(said()).toBe('Mon: Calls 1,000; Errors 0');
  expect(tip()!.textContent).toContain('Calls: 1,000');
  await user.keyboard('{ArrowRight}');
  expect(said()).toBe('Tue: Calls 2,000; Errors 1');
  expect(reader.getAttribute('aria-valuenow')).toBe('2');
  expect(tip()!.textContent).toContain('Errors: 1');
  await user.keyboard('{End}');
  expect(said()).toBe('Thu: Calls 4,000; Errors 3');
  await user.keyboard('{ArrowRight}');
  expect(said()).toBe('Thu: Calls 4,000; Errors 3');
  await user.keyboard('{ArrowLeft}');
  expect(said()).toBe('Wed: Calls 3,000; Errors 2');
  await user.keyboard('{Home}{ArrowDown}');
  expect(said()).toBe('Mon: Calls 1,000; Errors 0');
  await user.keyboard('{Escape}');
  expect(tip()).toBeNull();
  await user.keyboard('{ArrowUp}');
  expect(tip()!.textContent).toContain('Tue');
  await user.tab();
  expect(tip()).toBeNull();
});

test('a long chart is crossed in ten steps of a page', async () => {
  const user = userEvent.setup();
  const many = Array.from({ length: 100 }, (_, at) => ({ label: `d${at}`, values: { calls: at } }));
  render(<LineChart title="Traffic" series={[series[0]!]} data={many} />);
  await user.tab();
  await user.keyboard('{PageDown}');
  expect(said()).toBe('d0: Calls 0');
  await user.keyboard('{PageUp}');
  expect(said()).toBe('d10: Calls 10');
});

test('the pointer shows the place it is over, and leaves nothing behind', () => {
  render(<BarChart title="Traffic" series={series} data={data} />);
  const reader = screen.getByRole('slider');
  fireEvent.pointerMove(reader, { clientX: 475 });
  expect(tip()!.textContent).toContain('Thu');
  fireEvent.pointerLeave(reader);
  expect(tip()).toBeNull();
});

test('the reader stays in place when the data gets shorter', async () => {
  const user = userEvent.setup();
  const view = render(<BarChart title="Traffic" series={series} data={data} />);
  await user.tab();
  await user.keyboard('{End}');
  view.rerender(<BarChart title="Traffic" series={series} data={data.slice(0, 2)} />);
  expect(said()).toBe('Tue: Calls 2,000; Errors 1');
});

test('what happened at a place is said there too', async () => {
  const user = userEvent.setup();
  const marks = [{ at: 'Tue', words: 'Ines Duarte made a key' }];
  render(<StackedBar title="Traffic" series={series} data={data} marks={marks} />);
  await user.tab();
  expect(said()).not.toContain('Ines');
  await user.keyboard('{ArrowRight}');
  expect(said()).toBe('Tue: Calls 2,000; Errors 1; Ines Duarte made a key');
  expect(tip()!.textContent).toContain('Ines Duarte made a key');
});

test('two places of one name stay two places, and a mark finds its own', () => {
  const twice = [
    { id: 'yesterday', label: '13:00', values: { calls: 5 } },
    { id: 'night', label: '02:00', values: { calls: 1 } },
    { id: 'today', label: '13:00', values: { calls: 9 } },
  ];
  const marks = [{ at: 'today', words: 'A change' }];
  render(<StackedBar title="Traffic" series={[series[0]!]} data={twice} marks={marks} />);
  const bars = [...document.querySelectorAll('[data-bar]')].map((one) =>
    Number(one.getAttribute('x')),
  );
  expect(new Set(bars).size).toBe(3);
  expect(Number(document.querySelector('[data-mark]')!.getAttribute('x'))).toBeGreaterThan(
    bars[2]!,
  );
  expect(within(screen.getByRole('list', { name: 'Marks' })).getByText('13:00')).toBeTruthy();
});
