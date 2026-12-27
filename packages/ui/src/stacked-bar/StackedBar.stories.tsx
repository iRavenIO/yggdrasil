import type { Meta, StoryObj } from '@storybook/react-vite';
import { StackedBar } from './StackedBar';

const series = [
  { key: 'calls', name: 'Calls' },
  { key: 'errors', name: 'Errors' },
];
const data = [
  { label: 'Monday', values: { calls: 12, errors: 2 } },
  { label: 'Tuesday', values: { calls: 18, errors: 1 } },
];

const meta: Meta<typeof StackedBar> = {
  title: 'Charts/StackedBar',
  component: StackedBar,
  args: { title: 'Calls by day', series, data },
};
export default meta;
type Story = StoryObj<typeof StackedBar>;

export const Default: Story = {};
export const Loading: Story = { args: { loading: true } };
export const Empty: Story = { args: { data: [] } };
export const Failed: Story = {
  args: { error: { code: 'internal', message: 'The server failed.', requestId: 'r-1' } },
};
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen',
    series: [{ key: 'calls', name: 'Benutzerberechtigungsverwaltungseinstellungen' }],
  },
};
