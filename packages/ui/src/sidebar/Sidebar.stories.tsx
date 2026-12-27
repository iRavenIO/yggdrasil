import type { Meta, StoryObj } from '@storybook/react-vite';
import { Activity, Boxes, Gauge, Shield } from 'lucide-react';
import { Sidebar } from './Sidebar';

const meta: Meta<typeof Sidebar> = {
  title: 'Layout/Sidebar',
  component: Sidebar,
  args: {
    groups: [
      { id: 'home', items: [{ id: 'home', label: 'Home', href: '/' }] },
      {
        id: 'access',
        label: 'Access',
        items: [
          { id: 'users', label: 'Users', href: '/users', current: true },
          { id: 'groups', label: 'Groups', href: '/groups' },
        ],
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Sidebar>;

export const Default: Story = {};
export const Places: Story = {
  args: {
    groups: [
      {
        id: 'places',
        items: [
          {
            id: 'o',
            label: 'Overview',
            href: '/',
            icon: <Gauge />,
            current: true,
            badge: 2,
          },
          { id: 't', label: 'Traces', href: '/traces', icon: <Activity /> },
          { id: 'm', label: 'Models', href: '/models', icon: <Boxes /> },
          { id: 'r', label: 'Rules and guards', href: '/rules', icon: <Shield /> },
        ],
      },
    ],
  },
};
export const RouterLinks: Story = {
  args: { renderLink: (item, children) => <a href={item.href}>{children}</a> },
};
export const Loading: Story = { args: { loading: true } };
export const Empty: Story = { args: { groups: [] } };
export const German: Story = {
  args: {
    groups: [
      {
        id: 'a',
        label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
        items: [
          {
            id: 'b',
            label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
            href: '/b',
          },
        ],
      },
    ],
  },
};
