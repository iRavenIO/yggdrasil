import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Drawer } from './Drawer';

const meta: Meta<typeof Drawer> = {
  title: 'Feedback/Drawer',
  component: Drawer,
  args: {
    defaultOpen: true,
    title: 'Rename the group',
    description: 'The new name is shown everywhere.',
    children: <p>Content</p>,
    footer: <Button variant="primary">Save</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof Drawer>;

export const Open: Story = {};
export const Closed: Story = { args: { defaultOpen: false, trigger: <Button>Open</Button> } };
export const AtStart: Story = { args: { side: 'start' } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    footer: <Button>Benutzerberechtigungsverwaltungseinstellungen</Button>,
  },
};
