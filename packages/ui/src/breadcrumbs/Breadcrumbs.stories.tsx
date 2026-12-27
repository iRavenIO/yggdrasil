import type { Meta, StoryObj } from '@storybook/react-vite';
import { Breadcrumbs } from './Breadcrumbs';

const meta: Meta<typeof Breadcrumbs> = {
  title: 'Layout/Breadcrumbs',
  component: Breadcrumbs,
  args: {
    items: [
      { id: 'access', label: 'Access', href: '/access' },
      { id: 'users', label: 'Users', href: '/access/users' },
      { id: 'one', label: 'Ada' },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Breadcrumbs>;

export const Default: Story = {};
export const RouterLinks: Story = {
  args: { renderLink: (item) => <a href={item.href}>{item.label}</a> },
};
export const German: Story = {
  args: {
    items: [
      {
        id: 'a',
        label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
        href: '/a',
      },
      {
        id: 'b',
        label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      },
    ],
  },
};
