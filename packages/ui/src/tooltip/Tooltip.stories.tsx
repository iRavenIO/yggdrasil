import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Tooltip } from './Tooltip';

const meta: Meta<typeof Tooltip> = {
  title: 'Feedback/Tooltip',
  component: Tooltip,
  args: { content: 'Shown in UTC', children: <Button>Help</Button> },
};
export default meta;
type Story = StoryObj<typeof Tooltip>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const Disabled: Story = { args: { children: <Button disabled>Help</Button> } };
export const German: Story = {
  args: {
    defaultOpen: true,
    content: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
  },
};
