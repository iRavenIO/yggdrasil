import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { Slider } from './Slider';

const meta: Meta<typeof Slider> = {
  title: 'Forms/Slider',
  component: Slider,
  args: { defaultValue: 40 },
  decorators: [
    (Story) => (
      <Field label="Weight">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Slider>;

export const Default: Story = {};
export const Limit: Story = { args: { defaultValue: 100 } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { format: (v: number) => `${v} Aufbewahrungsfristenüberschreitungen` },
};
