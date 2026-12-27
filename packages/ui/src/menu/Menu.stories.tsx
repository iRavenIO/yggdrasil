import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Menu } from './Menu';

const items = [
  { id: 'rename', label: 'Rename' },
  { id: 'copy', label: 'Copy', disabled: true },
  { id: 'delete', label: 'Delete', danger: true },
];

const meta: Meta<typeof Menu> = {
  title: 'Actions/Menu',
  component: Menu,
  args: { trigger: <Button>Actions</Button>, items },
};
export default meta;
type Story = StoryObj<typeof Menu>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const Loading: Story = { args: { defaultOpen: true, loading: true } };
export const Empty: Story = { args: { defaultOpen: true, items: [] } };
export const WithAChoice: Story = {
  args: {
    defaultOpen: true,
    items: [
      {
        id: 'theme',
        label: 'Theme',
        value: 'system',
        options: [
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ],
        onValueChange: () => {},
      },
      ...items,
    ],
  },
};
export const Disabled: Story = { args: { trigger: <Button disabled>Actions</Button> } };
export const German: Story = {
  args: {
    defaultOpen: true,
    items: [{ id: 'a', label: 'Benutzerberechtigungsverwaltungseinstellungen zurücksetzen' }],
  },
};
