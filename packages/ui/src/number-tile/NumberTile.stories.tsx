import type { Meta, StoryObj } from '@storybook/react-vite';
import { NumberTile, NumberTiles } from './NumberTile';

const meta: Meta<typeof NumberTile> = {
  title: 'Data/NumberTile',
  component: NumberTile,
  args: { label: 'Calls', value: '2,318', note: '2,041 a week ago' },
};
export default meta;
type Story = StoryObj<typeof NumberTile>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Default: Story = {
  render: (args) => (
    <NumberTiles>
      <NumberTile {...args} />
      <NumberTile label="Refused" value="42" note="3 a week ago" />
      <NumberTile label="Slowest one in 20" value="7.9 s" note="7.1 s a week ago" />
      <NumberTile label="Spent" value="$86.40" note="$81.10 a week ago" />
    </NumberTiles>
  ),
};
export const Loading: Story = { ...Default, args: { loading: true } };
export const German: Story = {
  args: { label: long, note: long },
  render: (args) => (
    <NumberTiles>
      <NumberTile {...args} />
    </NumberTiles>
  ),
};
