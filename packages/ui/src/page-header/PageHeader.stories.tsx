import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { PageHeader } from './PageHeader';

const meta: Meta<typeof PageHeader> = {
  title: 'Layout/PageHeader',
  component: PageHeader,
  args: {
    title: 'Users',
    description: 'Who may sign in.',
    actions: <Button variant="primary">Invite</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof PageHeader>;

export const Default: Story = {};
export const Loading: Story = { args: { loading: true } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
  },
};
