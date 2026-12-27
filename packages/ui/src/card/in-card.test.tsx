// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { DataTable } from '../data-table/DataTable';
import { ErrorState } from '../error-state/ErrorState';
import { Card } from './Card';

const table = (
  <DataTable
    columns={[{ id: 'a', header: 'A', cell: () => 'x' }]}
    rows={[{}]}
    rowId={() => '1'}
    empty={{ title: 'None' }}
  />
);
const error = <ErrorState error={{ code: 'unavailable', message: 'No answer.' }} />;

test('a table and an error are cards of their own on a page', () => {
  render(
    <>
      {table}
      {error}
    </>,
  );
  expect(screen.getByRole('region', { name: 'Table' }).className).toContain('md:bg-card');
  expect(screen.getByRole('alert').className).toContain('bg-card');
});

test('in a card they have no frame: a card is never drawn in another', () => {
  render(
    <Card title="Calls">
      {table}
      {error}
    </Card>,
  );
  expect(screen.getByRole('region', { name: 'Table' }).className).not.toContain('bg-card');
  expect(screen.getByRole('alert').className).not.toContain('bg-card');
  for (const row of screen.getAllByRole('row')) expect(row.className).not.toContain('bg-card');
});
