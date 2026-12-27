import type { Meta, StoryObj } from '@storybook/react-vite';
import { Divider } from './Divider';

const meta: Meta<typeof Divider> = {
  title: 'Layout/Divider',
  component: Divider,
};
export default meta;
type Story = StoryObj<typeof Divider>;

export const Horizontal: Story = {};
export const Vertical: Story = { args: { orientation: 'vertical', decorative: false } };
export const German: Story = {
  render: () => (
    <div>
      <p className="wrap-anywhere">Benutzerberechtigungsverwaltungseinstellungen</p>
      <Divider />
    </div>
  ),
};
