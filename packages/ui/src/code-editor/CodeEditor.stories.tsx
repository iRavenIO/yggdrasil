import type { Meta, StoryObj } from '@storybook/react-vite';
import { CodeEditor } from './CodeEditor';

const meta: Meta<typeof CodeEditor> = {
  title: 'Forms/CodeEditor',
  component: CodeEditor,
  args: { label: 'Body', language: 'json', defaultValue: '{\n  "a": 1\n}' },
};
export default meta;
type Story = StoryObj<typeof CodeEditor>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: '' } };
export const Invalid: Story = { args: { defaultValue: '{"a": }' } };
export const Sql: Story = { args: { language: 'sql', defaultValue: 'select 1;' } };
export const Markdown: Story = { args: { language: 'markdown', defaultValue: '# Title' } };
export const Text: Story = { args: { language: 'text', defaultValue: 'plain' } };
export const ReadOnly: Story = { args: { readOnly: true } };
export const Disabled: Story = { args: { disabled: true } };
export const Error: Story = { args: { error: 'The server refused this body' } };
export const German: Story = {
  args: { label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' },
};
