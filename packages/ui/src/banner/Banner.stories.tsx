import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { Banner } from './Banner';

const meta: Meta<typeof Banner> = {
  title: 'Feedback/Banner',
  component: Banner,
  args: { title: 'Counters', children: 'The counters are being rebuilt.' },
};
export default meta;
type Story = StoryObj<typeof Banner>;

export const Information: Story = {};
export const Success: Story = { args: { tone: 'success' } };
export const Warning: Story = { args: { tone: 'warning' } };
export const Danger: Story = { args: { tone: 'danger', onDismiss: () => {} } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    children: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    actions: <Button>Benutzerberechtigungsverwaltungseinstellungen</Button>,
    onDismiss: () => {},
  },
};
