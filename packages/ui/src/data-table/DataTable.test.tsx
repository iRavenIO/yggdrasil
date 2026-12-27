// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { DataTable, type ColumnDef, type DataTableProps, type Sort } from './DataTable';

interface Row {
  id: string;
  name: string;
  calls: number;
}
const columns: ColumnDef<Row>[] = [
  { id: 'name', header: 'Name', sortKey: 'name', cell: ({ row }) => row.original.name },
  { id: 'calls', header: 'Calls', hideable: true, cell: ({ row }) => row.original.calls },
];
const many = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, calls: i }));

function Table(props: Partial<DataTableProps<Row>>) {
  return (
    <DataTable<Row>
      columns={columns}
      rows={many(3)}
      rowId={(row) => row.id}
      empty={{ title: 'Nothing here', text: 'Make one.' }}
      {...props}
    />
  );
}
const bodyRows = () => document.querySelectorAll('tbody tr[data-index]').length;
const violations = async () =>
  (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations.map(
    (v) => v.id,
  );

beforeEach(() => localStorage.clear());

it('renders 10,000 rows with fewer than 100 row elements in the page', () => {
  render(<Table rows={many(10_000)} />);
  expect(bodyRows()).toBeGreaterThan(0);
  expect(document.querySelectorAll('tr').length).toBeLessThan(100);
  expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe('10001');
});

it('sorts by the keyboard and says the order', async () => {
  const seen = vi.fn();
  function Sorted() {
    const [sort, setSort] = useState<Sort>();
    return (
      <Table
        {...(sort && { sort })}
        onSortChange={(next) => {
          seen(next);
          setSort(next);
        }}
      />
    );
  }
  render(<Sorted />);
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Name' }).focus();
  await user.keyboard('{Enter}');
  expect(seen).toHaveBeenLastCalledWith({ key: 'name', dir: 'asc' });
  const head = screen.getByRole('columnheader', { name: 'Name' });
  expect(head.getAttribute('aria-sort')).toBe('ascending');
  await user.keyboard(' ');
  expect(seen).toHaveBeenLastCalledWith({ key: 'name', dir: 'desc' });
  expect(head.getAttribute('aria-sort')).toBe('descending');
  expect(screen.queryByRole('button', { name: 'Calls' })).toBeNull();
});

it('remembers the chosen columns', async () => {
  const first = render(<Table storageKey="keys" />);
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Columns' }).focus();
  await user.keyboard('{Enter}');
  const box = await screen.findByRole('checkbox', { name: 'Calls' });
  expect(screen.queryByRole('checkbox', { name: 'Name' })).toBeNull();
  box.focus();
  await user.keyboard(' ');
  expect(screen.queryByRole('columnheader', { name: 'Calls' })).toBeNull();
  expect(await violations()).toEqual([]);
  first.unmount();
  render(<Table storageKey="keys" />);
  expect(screen.queryByRole('columnheader', { name: 'Calls' })).toBeNull();
  expect(screen.getByRole('columnheader', { name: 'Name' })).toBeTruthy();
});

it('a table that a page hides asks for nothing', () => {
  const more = vi.fn();
  render(<Table hasMore onLoadMore={more} />);
  const region = screen.getByRole('region');
  let seen = false;
  Object.defineProperty(region, 'checkVisibility', { value: () => seen });
  fireEvent.scroll(region);
  expect(more).not.toHaveBeenCalled();
  seen = true;
  fireEvent.scroll(region);
  expect(more).toHaveBeenCalledTimes(1);
});

it('a table that has not drawn its last row is not at its end', () => {
  const more = vi.fn();
  // Of a thousand rows only the first are drawn, and jsdom gives no height: it looks like the end.
  const view = render(<Table hasMore onLoadMore={more} rows={many(1_000)} />);
  fireEvent.scroll(screen.getByRole('region'));
  expect(more).not.toHaveBeenCalled();
  view.rerender(<Table hasMore onLoadMore={more} rows={many(3)} />);
  fireEvent.scroll(screen.getByRole('region'));
  expect(more).toHaveBeenCalledTimes(1);
});

it('with loadAtEnd off only the button loads more', async () => {
  const more = vi.fn();
  render(<Table hasMore onLoadMore={more} loadAtEnd={false} />);
  const region = screen.getByRole('region');
  fireEvent.scroll(region);
  fireEvent.scroll(region, { target: { scrollTop: 100 } });
  expect(more).not.toHaveBeenCalled();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Load more' }));
  expect(more).toHaveBeenCalledTimes(1);
});

it('loads more on the button and once on reaching the end', async () => {
  const more = vi.fn();
  const view = render(<Table hasMore onLoadMore={more} />);
  const region = screen.getByRole('region');
  const size = { scrollHeight: 1000, clientHeight: 480 };
  for (const [key, value] of Object.entries(size)) {
    Object.defineProperty(region, key, { configurable: true, value });
  }
  fireEvent.scroll(region, { target: { scrollTop: 100 } });
  expect(more).not.toHaveBeenCalled();
  fireEvent.scroll(region, { target: { scrollTop: 520 } });
  fireEvent.scroll(region, { target: { scrollTop: 520 } });
  expect(more).toHaveBeenCalledTimes(1);
  view.rerender(<Table hasMore onLoadMore={more} rows={many(6)} />);
  fireEvent.scroll(region, { target: { scrollTop: 520 } });
  expect(more).toHaveBeenCalledTimes(2);
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Load more' }).focus();
  await user.keyboard('{Enter}');
  expect(more).toHaveBeenCalledTimes(3);
  view.rerender(<Table hasMore onLoadMore={more} loading />);
  await user.keyboard('{Enter}');
  expect(more).toHaveBeenCalledTimes(3);
});

it('shows each state: loading, empty, error, and rows with a failed page', async () => {
  const view = render(<Table rows={[]} loading />);
  expect(screen.getByRole('status').textContent).toBe('Loading');
  expect(screen.queryByText('Nothing here')).toBeNull();
  expect(await violations()).toEqual([]);

  view.rerender(<Table rows={[]} />);
  expect(screen.getByText('Nothing here')).toBeTruthy();
  expect(screen.getByText('Make one.')).toBeTruthy();
  expect(await violations()).toEqual([]);

  const error = { code: 'internal', message: 'It failed.', requestId: 'req-9' };
  view.rerender(<Table rows={[]} error={error} />);
  expect(screen.getByRole('alert').textContent).toContain('req-9');
  expect(screen.queryByText('Nothing here')).toBeNull();
  expect(await violations()).toEqual([]);

  view.rerender(<Table error={error} />);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getByText('Row 1')).toBeTruthy();
});

it('opens a row by the keyboard and by a press, and selects without opening', async () => {
  const opened = vi.fn();
  function Selecting() {
    const [selected, setSelected] = useState(new Set<string>());
    return <Table onRowOpen={opened} selection={{ selected, onChange: setSelected }} />;
  }
  render(<Selecting />);
  const user = userEvent.setup();
  const rows = () => [...document.querySelectorAll<HTMLElement>('tbody tr[data-index]')];
  rows()[0]!.focus();
  await user.keyboard('{ArrowDown}');
  expect(document.activeElement).toBe(rows()[1]);
  await user.keyboard('{Enter}');
  expect(opened).toHaveBeenLastCalledWith(many(3)[1]);
  await user.keyboard('{ArrowUp}');
  expect(document.activeElement).toBe(rows()[0]);

  const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select row r2' });
  box.focus();
  await user.keyboard(' ');
  expect(box.checked).toBe(true);
  const all = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all rows' });
  expect(all.indeterminate).toBe(true);
  await user.click(all);
  await waitFor(() => expect(box.checked && all.checked).toBe(true));
  expect(opened).toHaveBeenCalledTimes(1);
  await user.click(screen.getByText('Row 2'));
  expect(opened).toHaveBeenCalledTimes(2);
  expect(await violations()).toEqual([]);
});

it('a control in a cell stays the same one, with its state and the focus, when the table is drawn again', async () => {
  const user = userEvent.setup();
  function Counter() {
    const [n, setN] = useState(0);
    return <button onClick={() => setN(n + 1)}>pressed {n}</button>;
  }
  // As pages write it: the columns are made anew each time.
  const table = () => (
    <Table rows={many(1)} columns={[{ id: 'do', header: 'Do', cell: () => <Counter /> }]} />
  );
  const { rerender } = render(table());
  const button = screen.getByRole('button');
  await user.click(button);
  rerender(table());
  expect(screen.getByRole('button')).toBe(button);
  expect(button.textContent).toBe('pressed 1');
  expect(document.activeElement).toBe(button);
});

it('a lesser column is left out on a narrow screen, header and cells', () => {
  const { container } = render(
    <DataTable
      columns={[
        { id: 'name', header: 'Name', cell: () => 'a' },
        { id: 'cost', header: 'Cost', lesser: true, cell: () => '1' },
      ]}
      rows={[{ id: 'r' }]}
      rowId={(row) => row.id}
      empty={{ title: 'None' }}
    />,
  );
  const hidden = [...container.querySelectorAll('.max-md\\:hidden')];
  expect(hidden.map((one) => one.textContent)).toEqual(['Cost', '1']);
});

it('leaves a column out until it is chosen, and has the choice where the page puts it', async () => {
  const later = columns.map((one) => (one.id === 'calls' ? { ...one, offAtFirst: true } : one));
  function Page() {
    const [place, setPlace] = useState<HTMLElement | null>(null);
    return (
      <>
        <div data-testid="tools" ref={setPlace} />
        <Table columns={later} storageKey="keys" chooserIn={place} />
      </>
    );
  }
  render(<Page />);
  const user = userEvent.setup();
  expect(screen.queryByRole('columnheader', { name: 'Calls' })).toBeNull();
  const button = screen.getByRole('button', { name: 'Columns' });
  expect(screen.getByTestId('tools').contains(button)).toBe(true);
  await user.click(button);
  await user.click(await screen.findByRole('checkbox', { name: 'Calls' }));
  expect(screen.getByRole('columnheader', { name: 'Calls' })).toBeTruthy();
  expect(localStorage.getItem('keys')).toBe('[]');
});

it('a text that is cut says itself whole in a tooltip, and one that fits has none', () => {
  const [name, calls] = columns;
  render(<Table columns={[{ ...name!, cut: true }, calls!]} />);
  const cell = screen.getByText('Row 1');
  const lay = (scrollWidth: number) =>
    Object.defineProperties(cell, {
      clientWidth: { value: 50, configurable: true },
      scrollWidth: { value: scrollWidth, configurable: true },
    });
  lay(90);
  fireEvent.pointerEnter(cell);
  expect(cell.title).toBe('Row 1');
  lay(50);
  fireEvent.pointerEnter(cell);
  expect(cell.title).toBe('');
});

it('a column for wide screens is left out between a phone and a desktop, header and cells', () => {
  const [name, calls] = columns;
  render(<Table columns={[name!, { ...calls!, wideOnly: true }]} />);
  expect(screen.getByRole('columnheader', { name: 'Calls' }).className).toContain(
    'md:max-lg:hidden',
  );
  expect(screen.getByText('2').closest('td')!.className).toContain('md:max-lg:hidden');
  cleanup();
  render(<Table columns={[name!, { ...calls!, wideOnly: 'wide' }]} />);
  expect(screen.getByText('2').closest('td')!.className).toContain('md:max-wide:hidden');
});

it('a list that could not be read can be asked for again', async () => {
  const again = vi.fn();
  render(<Table rows={[]} error={{ message: 'No answer.', code: 'x' }} onRetry={again} />);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(again).toHaveBeenCalledTimes(1);
});

it('takes the error, the way to ask again and its words as one', async () => {
  const again = vi.fn();
  const error = { code: 'internal', message: 'It failed.' };
  render(<Table rows={[]} failure={{ error, onRetry: again, labels: { retry: 'Once more' } }} />);
  await userEvent.click(screen.getByRole('button', { name: 'Once more' }));
  expect(again).toHaveBeenCalledOnce();
});
