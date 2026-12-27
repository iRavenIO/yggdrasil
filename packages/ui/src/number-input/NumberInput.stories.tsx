import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { NumberInput } from './NumberInput';

const meta: Meta<typeof NumberInput> = {
  title: 'Forms/NumberInput',
  component: NumberInput,
  args: { defaultValue: 10 },
  decorators: [
    (Story) => (
      <Field label="Retries">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof NumberInput>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: null } };
export const Error: Story = { args: { 'aria-invalid': true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  decorators: [
    (Story) => (
      <Field label="Wiederholungsversuchshöchstanzahlbegrenzung">
        <Story />
      </Field>
    ),
  ],
};
