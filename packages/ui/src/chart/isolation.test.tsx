// @vitest-environment jsdom
// Values stand alone, so that a right-to-left page does not turn "$1" or "2 ms" round.
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { LineChart } from '../line-chart/LineChart';
import { Progress } from '../progress/Progress';
import { Slider } from '../slider/Slider';
import { StackedBar } from '../stacked-bar/StackedBar';
import { ChartTable, ChartTooltip } from './parts';

const alone = (text: string) =>
  screen.getAllByText(text).every((one) => one.closest('bdi') !== null);

test('in a slider, a progress bar, a tooltip and the table of a chart', () => {
  render(
    <>
      <Slider aria-label="s" value={5} max={9} format={(n) => `$${n}`} onValueChange={() => {}} />
      <Progress label="p" value={1} max={4} />
      <ChartTooltip label="l" lines={[{ name: 'cost', value: '3 ms' }]} />
      <ChartTable title="t" head="h" columns={['c']} rows={[{ label: 'l', cells: ['$7'] }]} />
    </>,
  );
  for (const text of ['$5', '$0', '$9', '25%', '3 ms', '$7']) expect(alone(text), text).toBe(true);
});

test('the plot of a chart is laid out left to right, so that its ticks are not turned round', () => {
  const data = [{ label: 'a', values: { s: 1 } }];
  const series = [{ key: 's', name: 'S' }];
  const { container } = render(
    <>
      <LineChart title="l" series={series} data={data} />
      <StackedBar title="b" series={series} data={data} />
    </>,
  );
  const plots = container.querySelectorAll('svg[data-chart]');
  expect(plots).toHaveLength(2);
  for (const plot of plots) expect(plot.closest('[dir="ltr"]')).not.toBeNull();
});
