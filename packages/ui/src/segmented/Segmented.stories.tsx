import type { Meta, StoryObj } from '@storybook/react-vite';
import { Segmented } from './Segmented';

const meta: Meta<typeof Segmented> = {
  title: 'Forms/Segmented',
  component: Segmented,
  args: {
    label: 'What to show',
    options: [
      { value: 'calls', label: 'Calls' },
      { value: 'sessions', label: 'Sessions' },
      { value: 'live', label: 'Live' },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Segmented>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    options: [
      { value: 'a', label: long },
      { value: 'b', label: long },
    ],
  },
};
