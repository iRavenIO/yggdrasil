import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { MultiSelect } from './MultiSelect';

const options = [
  { value: 'gpt', label: 'Fast model' },
  { value: 'claude', label: 'Large model' },
  { value: 'old', label: 'Retired model', disabled: true },
];
const german = [{ value: 'lang', label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' }];
const meta: Meta<typeof MultiSelect> = {
  title: 'Forms/MultiSelect',
  component: MultiSelect,
  args: { options },
  decorators: [
    (Story) => (
      <Field label="Models">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof MultiSelect>;

export const Default: Story = { args: { defaultValue: ['gpt'] } };
export const Open: Story = { args: { defaultOpen: true, defaultValue: ['gpt'] } };
export const Empty: Story = {};
export const NoOptions: Story = { args: { options: [], defaultOpen: true } };
export const Loading: Story = { args: { loading: true, defaultOpen: true } };
export const Disabled: Story = { args: { disabled: true, defaultValue: ['gpt'] } };
export const German: Story = {
  args: { options: german, defaultValue: ['lang'], defaultOpen: true },
};
