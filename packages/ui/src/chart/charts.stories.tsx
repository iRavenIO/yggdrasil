// The numbers that are hard to draw, for all charts. The numbers are invented.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BarChart } from '../bar-chart/BarChart';
import { LineChart } from '../line-chart/LineChart';
import { Sparkline } from '../sparkline/Sparkline';
import { StackedBar } from '../stacked-bar/StackedBar';

const meta: Meta = { title: 'Charts/Numbers' };
export default meta;
type Story = StoryObj;

const two = [
  { key: 'a', name: 'Median' },
  { key: 'b', name: 'Slowest' },
];
const many = Array.from({ length: 12 }, (_, at) => ({ key: `s${at}`, name: `Model ${at + 1}` }));
const hours = Array.from({ length: 24 }, (_, at) => `${String(at).padStart(2, '0')}:00`);
const wave = (at: number, turn: number) => 6 + ((at * 7 + turn * 5) % 11);

export const Lines: Story = {
  render: () => (
    <LineChart
      title="Time to answer"
      series={two}
      format={(value) => `${value} s`}
      data={hours.map((label, at) => ({ label, values: { a: wave(at, 1), b: 12 + wave(at, 2) } }))}
    />
  ),
};
export const Gaps: Story = {
  render: () => (
    <LineChart
      title="Time to answer, with hours that are not known"
      series={two}
      format={(value) => `${value} s`}
      data={hours.map((label, at) => ({
        label,
        values: {
          a: at > 5 && at < 9 ? null : wave(at, 1),
          b: at === 12 || at === 14 ? null : 12 + wave(at, 2),
        },
      }))}
    />
  ),
};
export const OnePoint: Story = {
  render: () => (
    <>
      <LineChart title="Line" series={two} data={[{ label: 'Today', values: { a: 4, b: 7 } }]} />
      <BarChart title="Bars" series={two} data={[{ label: 'Today', values: { a: 4, b: 7 } }]} />
      <Sparkline title="Spark" data={[{ label: 'Today', value: 4 }]} />
    </>
  ),
};
export const LargeBesideSmall: Story = {
  render: () => (
    <BarChart
      title="Tokens"
      series={two}
      data={[
        { label: 'Mon', values: { a: 9_400_000_000_000, b: 1 } },
        { label: 'Tue', values: { a: 7_100_000_000_000, b: 40 } },
        { label: 'Wed', values: { a: 0, b: 2_000_000_000 } },
      ]}
    />
  ),
};
export const VerySmall: Story = {
  render: () => (
    <LineChart
      title="Share"
      series={two}
      data={hours.map((label, at) => ({ label, values: { a: wave(at, 1) / 1e7, b: 0 } }))}
    />
  ),
};
export const BelowZero: Story = {
  render: () => (
    <StackedBar
      title="Change"
      series={two}
      data={[
        { label: 'Mon', values: { a: 9, b: -3 } },
        { label: 'Tue', values: { a: -5, b: -2 } },
        { label: 'Wed', values: { a: 4, b: 6 } },
      ]}
    />
  ),
};
export const ManyLines: Story = {
  render: () => (
    <LineChart
      title="Many models"
      series={many}
      data={hours.map((label, at) => ({
        label,
        values: Object.fromEntries(many.map(({ key }, turn) => [key, turn * 9 + wave(at, turn)])),
      }))}
    />
  ),
};
export const German: Story = {
  render: () => (
    <LineChart
      title="Benutzerberechtigungsverwaltungseinstellungen"
      series={[{ key: 'a', name: 'Benutzerberechtigungsverwaltungseinstellungen' }]}
      data={[
        { label: 'Benutzerberechtigungsverwaltungseinstellungen', values: { a: 4 } },
        { label: 'Donnerstagnachmittag', values: { a: 6 } },
      ]}
    />
  ),
};
