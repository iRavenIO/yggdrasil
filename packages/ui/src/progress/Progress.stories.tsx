import type { Meta, StoryObj } from '@storybook/react-vite';
import { Progress } from './Progress';

const meta: Meta<typeof Progress> = {
  title: 'Feedback/Progress',
  component: Progress,
  args: { label: 'Upgrade', value: 50 },
};
export default meta;
type Story = StoryObj<typeof Progress>;

export const Half: Story = {};
export const Unknown: Story = { args: { value: null } };
export const Error: Story = { args: { error: 'The copy stopped.' } };
export const German: Story = {
  args: { label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung' },
};
