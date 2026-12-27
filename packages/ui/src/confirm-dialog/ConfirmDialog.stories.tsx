import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { ConfirmDialog } from './ConfirmDialog';

const meta: Meta<typeof ConfirmDialog> = {
  title: 'Feedback/ConfirmDialog',
  component: ConfirmDialog,
  args: {
    defaultOpen: true,
    title: 'Delete the group',
    description: 'Its members lose their access.',
    name: 'research',
    onConfirm: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof ConfirmDialog>;

export const Open: Story = {};
export const Closed: Story = { args: { defaultOpen: false, trigger: <Button>Delete</Button> } };
export const Error: Story = { args: { error: 'conflict: the group still has members.' } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    name: 'Benutzerberechtigungsverwaltungseinstellungen',
  },
};
