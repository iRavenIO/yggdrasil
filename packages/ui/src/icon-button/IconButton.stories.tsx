import type { Meta, StoryObj } from '@storybook/react-vite';
import { Trash2 } from 'lucide-react';
import { IconButton } from './IconButton';

const meta: Meta<typeof IconButton> = {
  title: 'Actions/IconButton',
  component: IconButton,
  args: { label: 'Delete', icon: <Trash2 aria-hidden className="size-4" /> },
};
export default meta;
type Story = StoryObj<typeof IconButton>;

export const Default: Story = {};
export const Focus: Story = { args: { autoFocus: true } };
export const Loading: Story = { args: { loading: true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = { args: { label: 'Zugriffsschlüssel unwiderruflich löschen' } };
