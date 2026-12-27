import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Popover } from './Popover';

const meta: Meta<typeof Popover> = {
  title: 'Feedback/Popover',
  component: Popover,
  args: { trigger: <Button>Details</Button>, label: 'Details', children: <p>Content</p> },
};
export default meta;
type Story = StoryObj<typeof Popover>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const German: Story = {
  args: {
    defaultOpen: true,
    label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    children: <p>Benutzerberechtigungsverwaltungseinstellungen</p>,
  },
};
