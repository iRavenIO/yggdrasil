import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildTree } from './nodes';
import { TraceTree } from './TraceTree';

const span = (id: string, parent: string, name: string, status: 'ok' | 'error' = 'ok') => ({
  span: id,
  parent,
  kind: 'agent',
  name,
  at: 0,
  ms: 120,
  status,
  credits: 10,
});
const root = buildTree([span('a', '', 'answer'), span('b', 'a', 'search', 'error')]);

const meta: Meta<typeof TraceTree> = {
  title: 'Special/TraceTree',
  component: TraceTree,
  args: { root, selected: 'a', onSelect: () => {} },
};
export default meta;
type Story = StoryObj<typeof TraceTree>;

export const Default: Story = {};
export const Empty: Story = { args: { root: [] } };
export const German: Story = {
  args: {
    root: buildTree([span('a', '', 'Benutzerberechtigungsverwaltungseinstellungsabfrage')]),
    labels: { tree: 'Verarbeitungsschritte', kind: () => 'Werkzeugaufruf' },
  },
};
