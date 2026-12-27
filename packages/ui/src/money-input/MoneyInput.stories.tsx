import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { MoneyInput } from './MoneyInput';

const meta: Meta<typeof MoneyInput> = {
  title: 'Forms/MoneyInput',
  component: MoneyInput,
  args: { defaultValue: 12_500_000 },
  decorators: [
    (Story) => (
      <Field label="Ceiling">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof MoneyInput>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: null } };
export const Error: Story = { args: { defaultValue: -1 } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    defaultValue: -1,
    labels: { negative: 'Der Höchstbetragsüberschreitungsschwellenwert darf nicht negativ sein.' },
  },
};
