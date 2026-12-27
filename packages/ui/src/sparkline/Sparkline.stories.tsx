import type { Meta, StoryObj } from '@storybook/react-vite';
import { Sparkline } from './Sparkline';

const data = [
  { label: 'Alpha', value: 12 },
  { label: 'Beta', value: 7 },
];

const meta: Meta<typeof Sparkline> = {
  title: 'Charts/Sparkline',
  component: Sparkline,
  args: { title: 'Calls by day', data },
};
export default meta;
type Story = StoryObj<typeof Sparkline>;

export const Default: Story = {};
export const Loading: Story = { args: { loading: true } };
export const Empty: Story = { args: { data: [] } };
export const Failed: Story = {
  args: { error: { code: 'internal', message: 'The server failed.', requestId: 'r-1' } },
};
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen',
    data: [{ label: 'Benutzerberechtigungsverwaltungseinstellungen', value: 1 }],
  },
};
