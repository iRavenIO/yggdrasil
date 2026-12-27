import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'Actions/Button',
  component: Button,
  args: { children: 'Save' },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = { args: { variant: 'primary' } };
export const Secondary: Story = { args: { variant: 'secondary' } };
export const Quiet: Story = { args: { variant: 'quiet' } };
export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };
export const Focus: Story = { args: { autoFocus: true } };
export const Loading: Story = { args: { variant: 'primary', loading: true } };
export const Disabled: Story = { args: { disabled: true } };
export const DisabledPrimary: Story = { args: { variant: 'primary', disabled: true } };
export const DisabledDanger: Story = {
  args: { variant: 'danger', disabled: true, children: 'Delete' },
};
export const German: Story = {
  args: { children: 'Benutzerberechtigungsverwaltungseinstellungen unwiderruflich speichern' },
};
