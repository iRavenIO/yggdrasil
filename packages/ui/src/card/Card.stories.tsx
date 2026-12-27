import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Card } from './Card';

const meta: Meta<typeof Card> = {
  title: 'Layout/Card',
  component: Card,
  args: { title: 'Budget', description: 'This month.', children: <p>Content</p> },
};
export default meta;
type Story = StoryObj<typeof Card>;

export const Default: Story = {};
export const Loading: Story = { args: { loading: true } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
  },
};
export const Untitled: Story = { args: { title: undefined as never } };
export const WithFooter: Story = { args: { footer: <Button>Save</Button> } };
