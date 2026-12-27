import type { Meta, StoryObj } from '@storybook/react-vite';
import { Conversation } from './Conversation';

const meta: Meta<typeof Conversation> = {
  title: 'Special/Conversation',
  component: Conversation,
  args: {
    door: 'openai_chat',
    input: JSON.stringify({ messages: [{ role: 'user', content: 'What is the weather?' }] }),
    output: JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Mild.' } }] }),
    ticket: () => Promise.resolve({ url: '/nothing' }),
  },
};
export default meta;
type Story = StoryObj<typeof Conversation>;

export const Default: Story = {};
export const Empty: Story = { args: { input: '', output: '' } };
export const Unknown: Story = { args: { door: 'embeddings' } };
export const German: Story = {
  args: {
    labels: {
      raw: 'Unverarbeitete Aufzeichnungsdaten anzeigen',
      role: () => 'Antwortendes Sprachverarbeitungsmodell',
    },
  },
};
