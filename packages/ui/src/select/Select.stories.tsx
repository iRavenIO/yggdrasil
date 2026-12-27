import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { Select } from './Select';

const options = [
  { value: 'fast', label: 'Fast model' },
  { value: 'large', label: 'Large model' },
  { value: 'old', label: 'Retired model', disabled: true },
];
const german = [{ value: 'lang', label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' }];
const meta: Meta<typeof Select> = {
  title: 'Forms/Select',
  component: Select,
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
type Story = StoryObj<typeof Select>;

export const Default: Story = {};
export const Chosen: Story = { args: { defaultValue: 'fast' } };
export const Open: Story = { args: { defaultOpen: true, defaultValue: 'fast' } };
export const Empty: Story = { args: { options: [], defaultOpen: true } };
export const Loading: Story = { args: { loading: true } };
export const Chip: Story = { args: { defaultValue: 'fast', chip: { on: false } } };
export const ChipOn: Story = { args: { defaultValue: 'fast', chip: { on: true } } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = { args: { options: german, defaultValue: 'lang', defaultOpen: true } };
