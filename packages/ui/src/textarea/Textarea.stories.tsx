import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { Textarea } from './Textarea';

const meta: Meta<typeof Textarea> = {
  title: 'Forms/Textarea',
  component: Textarea,
  decorators: [
    (Story) => (
      <Field label="Description">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Textarea>;

export const Default: Story = { args: { defaultValue: 'A short text' } };
export const Empty: Story = { args: { placeholder: 'Type here' } };
export const Focus: Story = { args: { autoFocus: true } };
export const Error: Story = { args: { 'aria-invalid': true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { defaultValue: 'Benutzerberechtigungsverwaltungseinstellungen' },
};
