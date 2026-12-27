import type { Meta, StoryObj } from '@storybook/react-vite';
import { CommandMenu } from './CommandMenu';

const groups = [
  {
    heading: 'Pages',
    items: [{ id: 'users', label: 'Users', onSelect: () => {} }],
  },
];

const meta: Meta<typeof CommandMenu> = {
  title: 'Actions/CommandMenu',
  component: CommandMenu,
  args: { groups, defaultOpen: true },
};
export default meta;
type Story = StoryObj<typeof CommandMenu>;

export const Default: Story = {};
export const Objects: Story = {
  args: {
    groups: [
      {
        heading: 'Objects',
        items: [
          { id: 'a', label: 'support-reply', detail: 'Name', onSelect: () => {} },
          { id: 'b', label: 'Ines Duarte', detail: 'ines@example.com', onSelect: () => {} },
        ],
      },
    ],
  },
};
export const Empty: Story = { args: { groups: [] } };
export const Loading: Story = { args: { groups: [], loading: true } };
export const Closed: Story = { args: { defaultOpen: false } };
export const German: Story = {
  args: {
    groups: [
      {
        heading: 'Seiten',
        items: [
          {
            id: 'x',
            label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung',
            onSelect: () => {},
          },
        ],
      },
    ],
  },
};
