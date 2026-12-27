import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { DataTable, type ColumnDef, type DataTableProps } from './DataTable';

interface Row {
  id: string;
  name: string;
  calls: number;
}

const columns: ColumnDef<Row>[] = [
  { id: 'name', header: 'Name', sortKey: 'name', cell: ({ row }) => row.original.name },
  {
    id: 'calls',
    header: 'Calls',
    align: 'end',
    hideable: true,
    cell: ({ row }) => row.original.calls,
  },
];
const rows: Row[] = [
  { id: 'a', name: 'Alpha', calls: 12 },
  { id: 'b', name: 'Beta', calls: 7 },
];

const meta: Meta<DataTableProps<Row>> = {
  title: 'Data/DataTable',
  component: DataTable<Row>,
  args: { columns, rows, rowId: (row) => row.id, empty: { title: 'No keys yet' } },
};
export default meta;
type Story = StoryObj<DataTableProps<Row>>;

export const Default: Story = { args: { sort: { key: 'name', dir: 'asc' }, hasMore: true } };
export const Selectable: Story = {
  args: {
    selection: { selected: new Set(['a']), onChange: () => {} },
    onRowOpen: () => {},
  },
};
export const Loading: Story = { args: { rows: [], loading: true } };
export const Empty: Story = {
  args: {
    rows: [],
    empty: {
      title: 'No keys yet',
      text: 'A key lets a program call a model.',
      action: <Button>Make a key</Button>,
    },
  },
};
export const Failed: Story = {
  args: { rows: [], error: { code: 'internal', message: 'The server failed.', requestId: 'r-1' } },
};
export const German: Story = {
  args: {
    columns: [
      {
        id: 'name',
        header: 'Benutzerberechtigungsverwaltungseinstellungen',
        sortKey: 'name',
        hideable: true,
        cell: () => 'Datenschutzfolgenabschätzungsbeauftragte',
      },
    ],
    hasMore: true,
    labels: { loadMore: 'Weitere Einträge nachladen', columns: 'Angezeigte Spalten' },
  },
};
