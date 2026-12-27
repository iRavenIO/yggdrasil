import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { DatePicker } from './DatePicker';

const meta: Meta<typeof DatePicker> = {
  title: 'Forms/DatePicker',
  component: DatePicker,
  args: { locale: 'en-GB', today: '2026-12-22' },
  decorators: [
    (Story) => (
      <Field label="Start">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof DatePicker>;

export const Default: Story = {};
export const Chosen: Story = { args: { defaultValue: '2028-02-29' } };
export const Open: Story = { args: { defaultOpen: true, min: '2026-12-10', max: '2026-12-24' } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    locale: 'de-DE',
    defaultOpen: true,
    labels: { calendar: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' },
  },
};
export const Dutch: Story = { args: { locale: 'nl', defaultOpen: true } };
