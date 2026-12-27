import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { TagInput } from './TagInput';

const meta: Meta<typeof TagInput> = {
  title: 'Forms/TagInput',
  component: TagInput,
  args: { defaultValue: ['research', 'support'] },
  decorators: [
    (Story) => (
      <Field label="Tags">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof TagInput>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: [] } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { defaultValue: ['Aufbewahrungsfristenüberschreitungsbenachrichtigung'] },
};
