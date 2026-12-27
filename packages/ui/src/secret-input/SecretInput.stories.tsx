import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { SecretInput } from './SecretInput';

const meta: Meta<typeof SecretInput> = {
  title: 'Forms/SecretInput',
  component: SecretInput,
  decorators: [
    (Story) => (
      <Field label="Provider key">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof SecretInput>;

export const Empty: Story = {};
export const Saved: Story = { args: { saved: true } };
export const Disabled: Story = { args: { saved: true, disabled: true } };
export const German: Story = {
  args: {
    saved: true,
    labels: {
      saved: 'Ein Zugangsberechtigungsschlüssel ist gespeichert',
      replace: 'Zugangsberechtigungsschlüssel ersetzen',
    },
  },
};
