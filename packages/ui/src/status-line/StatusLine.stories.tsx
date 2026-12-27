import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusLine } from './StatusLine';

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung ';

const meta: Meta<typeof StatusLine> = {
  title: 'Feedback/StatusLine',
  component: StatusLine,
  args: { items: [{ id: 'a', tone: 'danger', text: 'A spending ceiling is reached.' }] },
};
export default meta;
type Story = StoryObj<typeof StatusLine>;

export const One: Story = {};
export const Several: Story = {
  args: {
    items: [
      { id: 'a', tone: 'info', text: 'An upgrade is running.' },
      { id: 'b', tone: 'warning', text: 'The traces do not answer.' },
      { id: 'c', tone: 'danger', text: 'A spending ceiling is reached.' },
    ],
  },
};
export const German: Story = {
  args: { items: [{ id: 'a', tone: 'warning', text: long.repeat(4) }] },
};
