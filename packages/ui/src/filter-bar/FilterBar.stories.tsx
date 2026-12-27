import type { Meta, StoryObj } from '@storybook/react-vite';
import { FilterBar, type FilterBarProps } from './FilterBar';
import type { FilterDef } from './filters';

const options = [
  { value: 'ok', label: 'Ok' },
  { value: 'error', label: 'Error' },
];
const defs: FilterDef[] = [
  { key: 'name', label: 'Name', kind: 'text' },
  { key: 'status', label: 'Status', kind: 'select', options },
  { key: 'model', label: 'Model', kind: 'multi', options },
  { key: 'time', label: 'Time', kind: 'date_range' },
  { key: 'cost', label: 'Cost', kind: 'number_range' },
  { key: 'user', label: 'User', kind: 'user', options },
  { key: 'group', label: 'Group', kind: 'group' },
  { key: 'tag', label: 'Tags', kind: 'tags' },
];

type Filters = Record<string, unknown>;
const meta: Meta<FilterBarProps<Filters>> = {
  title: 'Data/FilterBar',
  component: FilterBar<Filters>,
  args: { defs, value: {}, onChange: () => {} },
};
export default meta;
type Story = StoryObj<FilterBarProps<Filters>>;

export const Empty: Story = {};
export const Filled: Story = {
  args: {
    value: {
      name: 'chat',
      status: 'ok',
      model: ['error'],
      time: { from: '2026-01-01', to: '2026-01-31' },
      cost: { min: 1 },
      user: 'ok',
      tag: ['prod'],
    },
  },
};
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    defs: [
      { key: 'name', label: 'Benutzerberechtigungsverwaltungseinstellungen', kind: 'text' },
      { key: 'cost', label: 'Datenverarbeitungskostenobergrenze', kind: 'number_range' },
    ],
    value: { name: 'x' },
    labels: { clear: 'Sämtliche Filtereinstellungen zurücksetzen' },
  },
};
