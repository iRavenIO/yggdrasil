import type { Meta, StoryObj } from '@storybook/react-vite';
import { SecretOnce } from './SecretOnce';

const meta: Meta<typeof SecretOnce> = {
  title: 'Special/SecretOnce',
  component: SecretOnce,
  args: { secret: 'sk-odin-EXAMPLE-ONLY', onClose: () => {} },
};
export default meta;
type Story = StoryObj<typeof SecretOnce>;

export const Shown: Story = {};
export const Gone: Story = { args: { secret: null } };
export const German: Story = {
  args: {
    labels: {
      title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      warning: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      copy: 'Benutzerberechtigungsverwaltungseinstellungen',
      done: 'Benutzerberechtigungsverwaltungseinstellungen',
    },
  },
};
