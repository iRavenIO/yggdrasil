import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { Radio } from './Radio';

const options = [
  { value: 'all', label: 'All members' },
  { value: 'some', label: 'Chosen members' },
];

const meta: Meta<typeof Radio> = {
  title: 'Forms/Radio',
  component: Radio,
  args: { options, defaultValue: 'all' },
  decorators: [
    (Story) => (
      <Field label="Who may use it">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Radio>;

export const Default: Story = {};
export const Empty: Story = {
  args: { options: [] },
  // Without a group there is nothing for a label to name.
  decorators: [],
  render: (args) => <Radio {...args} />,
};
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    options: [{ value: 'a', label: 'Aufbewahrungsfristenüberschreitungsbenachrichtigungen' }],
  },
};
