import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { Combobox } from './Combobox';

const options = [
  { value: 'gpt', label: 'Fast model' },
  { value: 'claude', label: 'Large model' },
  { value: 'old', label: 'Retired model', disabled: true },
];
const german = [{ value: 'lang', label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' }];
const meta: Meta<typeof Combobox> = {
  title: 'Forms/Combobox',
  component: Combobox,
  args: { options },
  decorators: [
    (Story) => (
      <Field label="Model">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Combobox>;

export const Default: Story = {};
export const Open: Story = { args: { defaultOpen: true, defaultValue: 'gpt' } };
export const Empty: Story = { args: { options: [], defaultOpen: true } };
export const Loading: Story = { args: { loading: true, defaultOpen: true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = { args: { options: german, defaultValue: 'lang', defaultOpen: true } };
