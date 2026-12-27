import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Dialog } from './Dialog';

const meta: Meta<typeof Dialog> = {
  title: 'Feedback/Dialog',
  component: Dialog,
  args: {
    defaultOpen: true,
    title: 'Rename the group',
    description: 'The new name is shown everywhere.',
    children: <p>Content</p>,
    footer: <Button variant="primary">Save</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof Dialog>;

export const Open: Story = {};
export const Closed: Story = { args: { defaultOpen: false, trigger: <Button>Open</Button> } };
/** Taller than the screen: the head and the foot stay and what is between them scrolls. */
export const Tall: Story = {
  args: {
    labels: { cancel: 'Cancel' },
    children: Array.from({ length: 40 }, (_, at) => <p key={at}>Line {at + 1}</p>),
  },
};
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    footer: <Button>Benutzerberechtigungsverwaltungseinstellungen</Button>,
  },
};
