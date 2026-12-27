import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '../field/Field';
import { FileDrop } from './FileDrop';

const meta: Meta<typeof FileDrop> = {
  title: 'Forms/FileDrop',
  component: FileDrop,
  args: { onFiles: () => {}, accept: ['.csv', '.json'], maxBytes: 10_000_000 },
  decorators: [
    (Story) => (
      <Field label="Dataset file">
        <Story />
      </Field>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof FileDrop>;

export const Default: Story = {};
export const Any: Story = { args: { accept: undefined as never, multiple: true } };
export const Loading: Story = { args: { loading: true } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: { labels: { choose: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung' } },
};
