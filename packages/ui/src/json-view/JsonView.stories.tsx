import type { Meta, StoryObj } from '@storybook/react-vite';
import { JsonView } from './JsonView';

const meta: Meta<typeof JsonView> = {
  title: 'Data/JsonView',
  component: JsonView,
  args: { value: '{"name":"demo","list":[1,2]}' },
};
export default meta;
type Story = StoryObj<typeof JsonView>;

export const Default: Story = {};
export const NotJson: Story = { args: { value: 'not json <b>text</b>' } };
export const German: Story = {
  args: {
    value: 'x'.repeat(200_000),
    labels: {
      name: 'Rohdaten der Aufzeichnung',
      cut: 'Aus Platzgründen wird nur der erste Teil der Aufzeichnungsdaten angezeigt.',
    },
  },
};
