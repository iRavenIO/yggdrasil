import type { Meta, StoryObj } from '@storybook/react-vite';
import { Section } from './Section';

const meta: Meta<typeof Section> = {
  title: 'Layout/Section',
  component: Section,
  args: { title: 'Keys', description: 'The keys of this user.', children: <p>Content</p> },
};
export default meta;
type Story = StoryObj<typeof Section>;

export const Default: Story = {};
export const Loading: Story = { args: { loading: true } };
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    description: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
  },
};
