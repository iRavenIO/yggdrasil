import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox } from './Checkbox';

const meta: Meta<typeof Checkbox> = {
  title: 'Forms/Checkbox',
  component: Checkbox,
  args: { label: 'Send a mail' },
};
export default meta;
type Story = StoryObj<typeof Checkbox>;

export const Default: Story = {};
export const Checked: Story = { args: { defaultChecked: true } };
export const Mixed: Story = { args: { checked: 'indeterminate' } };
export const Focus: Story = { args: { autoFocus: true } };
export const Error: Story = { args: { 'aria-invalid': true } };
export const ErrorSaid: Story = { args: { error: 'Tick this to go on.' } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigungen per E-Mail senden' },
};
