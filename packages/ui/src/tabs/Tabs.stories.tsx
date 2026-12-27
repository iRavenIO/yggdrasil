import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs } from './Tabs';

const tabs = [
  { id: 'general', label: 'General', content: <p>General settings</p> },
  { id: 'keys', label: 'Keys', content: <p>Keys</p> },
  { id: 'usage', label: 'Usage', content: <p>Usage</p> },
];

const meta: Meta<typeof Tabs> = {
  title: 'Layout/Tabs',
  component: Tabs,
  args: { tabs },
};
export default meta;
type Story = StoryObj<typeof Tabs>;

export const Default: Story = {};
export const Disabled: Story = {
  args: { tabs: [tabs[0]!, { ...tabs[1]!, disabled: true }] },
};
export const Empty: Story = { args: { tabs: [] } };
export const German: Story = {
  args: {
    tabs: [
      {
        id: 'a',
        label: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
        content: <p>Inhalt</p>,
      },
    ],
  },
};
