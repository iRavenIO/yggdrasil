import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { DateRangePicker } from './DateRangePicker';

const meta: Meta<typeof DateRangePicker> = {
  title: 'Forms/DateRangePicker',
  component: DateRangePicker,
  args: { locale: 'en-GB', today: '2026-12-22' },
  decorators: [
    (Story) => (
      <Field label="Period">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof DateRangePicker>;

export const Default: Story = {};
export const Chosen: Story = { args: { defaultValue: { from: '2026-12-01', to: '2026-12-22' } } };
export const Open: Story = {
  args: { defaultOpen: true, defaultValue: { from: '2026-12-01', to: '2026-12-05' } },
};
export const Limited: Story = {
  args: { defaultOpen: true, min: '2026-12-03', max: '2026-12-22', maxDays: 7 },
};
export const EndBeforeStart: Story = {
  args: { defaultValue: { from: '2026-12-22', to: '2026-12-01' } },
};
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    locale: 'de-DE',
    defaultOpen: true,
    labels: { pickStart: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' },
  },
};
