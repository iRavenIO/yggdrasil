import type { Meta, StoryObj } from '@storybook/react-vite';
import { Logo } from './Logo';

const meta: Meta<typeof Logo> = { title: 'Brand/Logo', component: Logo };

export default meta;

type Story = StoryObj<typeof Logo>;

export const Raven: Story = { args: { label: 'Odin' } };
export const Full: Story = { args: { label: 'Odin', shape: 'full' } };

export const Small: Story = { args: { label: 'Odin', small: true } };
export const OfTheCustomer: Story = {
  args: { label: 'Northwind', src: '/logo.svg', srcDark: '/logo-dark.svg' },
};

export const BesideAName: Story = {
  render: () => (
    <p className="flex items-center gap-2 text-text">
      <Logo small />
      <span className="font-display text-name font-bold">Northwind</span>
    </p>
  ),
};

export const German: Story = {
  render: () => (
    <p className="flex min-w-0 items-center gap-2 text-text">
      <Logo small />
      <span className="min-w-0 font-display text-name font-bold wrap-anywhere">
        Bundesausbildungsförderungsverwaltungsgesellschaft
      </span>
    </p>
  ),
};
