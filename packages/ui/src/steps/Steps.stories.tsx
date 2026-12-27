import type { Meta, StoryObj } from '@storybook/react-vite';
import { Steps } from './Steps';

const meta: Meta<typeof Steps> = {
  title: 'Special/Steps',
  component: Steps,
  args: {
    current: 'database',
    steps: [
      { id: 'licence', label: 'Licence' },
      { id: 'database', label: 'Database', description: 'Where the records are kept.' },
      { id: 'admin', label: 'First administrator' },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Steps>;

export const Second: Story = {};
export const Failed: Story = { args: { failed: true } };
export const Loading: Story = { args: { loading: true } };
export const German: Story = {
  args: {
    current: 'a',
    steps: [
      {
        id: 'a',
        label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
        description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      },
    ],
  },
};
