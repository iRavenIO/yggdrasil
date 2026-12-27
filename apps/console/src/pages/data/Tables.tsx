// The tables of a SQLite file, and the rows of one: always a page of rows, a part of the columns and
// the beginning of each cell, all from one version. Nothing is read whole, whatever its size.
import { Button, DataTable, Section } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { query, readSchema } from '../../api/hooks/muninn';
import type { SpaceFile, TableSchema } from '../../api/hooks/muninn';
import { Cell, partOf } from './Cell';
import { keyOf, useSpaceShelf } from './look';
import type { Look, RowsRead } from './look';
import { named, quoted } from './names';
import { ReadAt } from './ReadAt';
import { Refused } from './why';

const pageOfRows = 100;
const pageOfColumns = 30;

/** Three things for each column: the kind of the value, its beginning, and its size in bytes. */
function statement(table: TableSchema, from: number) {
  const parts = table.columns.slice(from, from + pageOfColumns).map(({ name }) => {
    const cell = quoted(name);
    return `typeof(${cell}), ${partOf(cell)}, octet_length(${cell})`;
  });
  // One row more than is shown says whether there are more.
  return `SELECT ${parts.join(', ')} FROM ${quoted(table.name)} LIMIT ? OFFSET ?`;
}

export function Tables({ space, file }: { space: string; file: SpaceFile }) {
  const { t } = useTranslation();
  const { tables, rows } = useSpaceShelf();
  const key = keyOf(file);
  const look = tables.of(key);
  // On the way back to the file the rows that were read last are there again.
  const [asked, setAsked] = useState<Asked | undefined>(rows.of(key).value);
  const table = asked && look.value?.[asked.table];

  const go = (next: Asked, of: TableSchema) => {
    setAsked(next);
    void rows.run(key, async (signal) => ({
      ...next,
      answer: await query(
        space,
        {
          file: file.id,
          version: file.version,
          sql: statement(of, next.column),
          params: [pageOfRows + 1, next.row],
        },
        signal,
      ),
    }));
  };
  return (
    <Section
      level={3}
      title={t('page.data.table.title')}
      actions={
        <>
          <Button
            loading={look.busy}
            onClick={() => {
              setAsked(undefined);
              rows.forget((one) => one === key);
              void tables.run(key, (signal) =>
                readSchema(space, file, signal).then((one) => one.tables),
              );
            }}
          >
            {t('page.data.table.show')}
          </Button>
        </>
      }
    >
      <Refused error={look.error} of="table" />
      <ReadAt at={look.at} />
      {look.value && (
        <DataTable
          // By place in the list: a name may be anything.
          rows={look.value.map((one, n) => ({ one, n }))}
          rowId={(row) => String(row.n)}
          empty={{ title: t('page.data.table.none') }}
          labels={{ table: t('page.data.table.list') }}
          columns={[
            {
              id: 'name',
              header: t('page.data.table.name'),
              cell: ({ row }) => <bdi>{named(row.original.one.name)}</bdi>,
            },
            {
              id: 'columns',
              header: t('page.data.table.columns'),
              align: 'end',
              cell: ({ row }) => row.original.one.columns.length,
            },
            {
              id: 'do',
              header: t('common.actions'),
              cell: ({ row }) => (
                <Button
                  aria-pressed={row.original.n === asked?.table}
                  onClick={() => go({ table: row.original.n, column: 0, row: 0 }, row.original.one)}
                >
                  <bdi>
                    {t('page.data.table.rowsOf', { name: named(row.original.one.name, 60) })}
                  </bdi>
                </Button>
              ),
            },
          ]}
        />
      )}
      {table && (
        <Rows
          key={asked.table}
          table={table}
          asked={asked}
          look={rows.of(key)}
          onGo={(next) => go(next, table)}
        />
      )}
    </Section>
  );
}

type Asked = Omit<RowsRead, 'answer'>;

interface RowsProps {
  table: TableSchema;
  asked: Asked;
  look: Look<RowsRead>;
  onGo: (next: Asked) => void;
}

function Rows({ table, asked, look, onGo: go }: RowsProps) {
  const { t, i18n } = useTranslation();
  const number = (n: number) => n.toLocaleString(i18n.language);

  const title = t('page.data.table.rowsOf', { name: named(table.name) });
  const answer = look.value?.answer;
  const rows = (answer?.rows ?? []).slice(0, pageOfRows).map((cells, n) => ({ cells, n }));
  const more = answer !== undefined && (answer.rows.length > pageOfRows || answer.truncated);
  const columns = table.columns.slice(asked.column, asked.column + pageOfColumns);
  const lastColumn = asked.column + columns.length;
  const from = asked.row + 1;
  const to = asked.row + rows.length;

  const steps = answer && (
    <div className="flex flex-wrap gap-2">
      {asked.row > 0 && (
        <Button onClick={() => go({ ...asked, row: Math.max(0, asked.row - pageOfRows) })}>
          {t('page.data.table.rowsBefore')}
        </Button>
      )}
      {more && rows.length > 0 && (
        <Button onClick={() => go({ ...asked, row: to })}>{t('page.data.table.rowsNext')}</Button>
      )}
      {asked.column > 0 && (
        <Button onClick={() => go({ ...asked, column: asked.column - pageOfColumns })}>
          {t('page.data.table.columnsBefore')}
        </Button>
      )}
      {lastColumn < table.columns.length && (
        <Button onClick={() => go({ ...asked, column: lastColumn })}>
          {t('page.data.table.columnsNext')}
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h4 className="text-body font-semibold wrap-anywhere">
        <bdi>{title}</bdi>
      </h4>
      <p role="status" className="text-body text-text-muted">
        {look.busy && t('common.loading')}
        {answer &&
          rows.length > 0 &&
          t(more ? 'page.data.table.rangeMore' : 'page.data.table.range', {
            from: number(from),
            to: number(to),
            version: answer.version,
          })}{' '}
        {answer &&
          table.columns.length > pageOfColumns &&
          t('page.data.table.columnRange', {
            from: number(asked.column + 1),
            to: number(lastColumn),
            all: number(table.columns.length),
          })}
      </p>
      <ReadAt at={look.at} />
      <Refused error={look.error} of="table" onRetry={() => go(asked)} />
      {steps}
      {answer && (
        <DataTable
          key={`${asked.row} ${asked.column}`}
          rows={rows}
          rowId={(row) => String(row.n)}
          empty={{ title: t('page.data.table.empty') }}
          labels={{ table: title }}
          columns={[
            {
              id: 'row',
              header: t('page.data.table.row'),
              align: 'end',
              cell: ({ row }) => number(from + row.original.n),
            },
            ...columns.map((column, n) => ({
              // By its place: names may be the same, or the name of something of the language.
              id: `c${n}`,
              header: named(column.name, 60),
              cell: ({ row }: { row: { original: (typeof rows)[number] } }) => {
                const [kind, value, size] = row.original.cells.slice(n * 3, n * 3 + 3);
                return (
                  <Cell
                    kind={String(kind)}
                    value={value ?? null}
                    size={typeof size === 'number' ? size : undefined}
                  />
                );
              },
            })),
          ]}
        />
      )}
    </div>
  );
}
