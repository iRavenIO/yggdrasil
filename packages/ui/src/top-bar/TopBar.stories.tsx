import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { TopBar } from './TopBar';

const meta: Meta<typeof TopBar> = {
  title: 'Layout/TopBar',
  component: TopBar,
  args: {
    start: <span>Odin</span>,
    center: <Button>Search</Button>,
    end: <Button>Account</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof TopBar>;

export const Default: Story = {};
export const German: Story = {
  args: {
    start: <span className="wrap-anywhere">Benutzerberechtigungsverwaltungseinstellungen</span>,
  },
};
