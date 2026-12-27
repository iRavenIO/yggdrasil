import type { Meta, StoryObj } from '@storybook/react-vite';
import { Link } from './Link';

const meta: Meta<typeof Link> = {
  title: 'Actions/Link',
  component: Link,
  args: { href: '#users', children: 'Users' },
};
export default meta;
type Story = StoryObj<typeof Link>;

export const Default: Story = {};
export const Focus: Story = { args: { autoFocus: true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { children: 'Zu den Benutzerberechtigungsverwaltungseinstellungen wechseln' },
};
