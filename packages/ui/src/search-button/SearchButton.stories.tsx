import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchButton } from './SearchButton';

const meta: Meta<typeof SearchButton> = {
  title: 'Layout/SearchButton',
  component: SearchButton,
  args: { keys: 'Ctrl K' },
};
export default meta;
type Story = StoryObj<typeof SearchButton>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Default: Story = {};
export const German: Story = { args: { label: long } };
