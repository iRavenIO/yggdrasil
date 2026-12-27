import type { Meta, StoryObj } from '@storybook/react-vite';
import { Activity, Gauge, Wallet } from 'lucide-react';
import { Sidebar } from '../sidebar/Sidebar';
import { BottomBar } from './BottomBar';

const items = [
  {
    id: 'overview',
    label: 'Overview',
    href: '/',
    icon: <Gauge aria-hidden />,
    current: true,
    badge: 2,
  },
  { id: 'traces', label: 'Traces', href: '/traces', icon: <Activity aria-hidden /> },
  { id: 'spending', label: 'Spending', href: '/spending', icon: <Wallet aria-hidden /> },
];
const meta: Meta<typeof BottomBar> = {
  title: 'Layout/BottomBar',
  component: BottomBar,
  args: { items, onSearch: () => {}, children: <Sidebar groups={[{ id: 'all', items }]} /> },
};
export default meta;
type Story = StoryObj<typeof BottomBar>;

export const Default: Story = {};
export const German: Story = {
  args: { items: items.map((one) => ({ ...one, label: 'Zugriffsprotokollierung' })) },
};
