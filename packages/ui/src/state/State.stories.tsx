import type { Meta, StoryObj } from '@storybook/react-vite';
import { State } from './State';

const meta: Meta<typeof State> = {
  title: 'Data/State',
  component: State,
  args: { tone: 'success', children: 'Answered' },
};
export default meta;
type Story = StoryObj<typeof State>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Good: Story = {};
export const Bad: Story = { args: { tone: 'danger', children: 'Refused' } };
export const Warning: Story = { args: { tone: 'warning', children: 'Second model' } };
export const Information: Story = { args: { tone: 'info', children: 'Not checked yet' } };
export const Off: Story = { args: { tone: 'off', children: 'Revoked' } };
export const German: Story = { args: { children: long } };
