import type { Meta, StoryObj } from '@storybook/react-vite';
import { Stack } from './Stack';

const meta: Meta<typeof Stack> = {
  title: 'Layout/Stack',
  component: Stack,
  args: { children: [<p key="a">One</p>, <p key="b">Two</p>] },
};
export default meta;
type Story = StoryObj<typeof Stack>;

export const Column: Story = {};
export const Row: Story = { args: { direction: 'row', gap: 2, align: 'center' } };
export const German: Story = {
  args: {
    children: <p className="wrap-anywhere">Benutzerberechtigungsverwaltungseinstellungen</p>,
  },
};
