// A statement on a table file of a shared space. The server decides what a statement may do; the page
// says which version it reads, and asks before one that writes. The statement is in no address and in
// no storage of the browser.
import { Button, Card, CodeEditor, DataTable, Dialog, Section } from '@iraven/odin-ui';
import { titled } from '../platform/Moment';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import type { components } from '../../api/generated/muninn';
import { query, spaceRoute } from '../../api/hooks/muninn';
import type { SpaceFile, SqlRows } from '../../api/hooks/muninn';
import { useAct } from '../access/useAct';
import { ownPress } from '../start/press';
import { Cell } from './Cell';
import { useLook } from './look';
import { named } from './names';
import { codeOf, Refused } from './why';

export interface StatementProps {
  space: string;
  file: SpaceFile;
  write: boolean;
  onSaved: (words: string) => Promise<void>;
  onAgain: () => void;
}

export function Statement({ space, file, write, onSaved, onAgain }: StatementProps) {
  const { t, i18n } = useTranslation();
  const [sql, setSql] = useState('');
  const look = useLook<{ answer: SqlRows; sql: string }>();
  const [asking, setAsking] = useState(false);
  const { act, busy, error } = useAct();
  const sent = useRef({ of: '', key: '' });
  const empty = sql.trim() === '';
  const next = file.version + 1;

  const read = () =>
    void look.run(async (signal) => ({
      sql,
      answer: await query(space, { file: file.id, sql, version: file.version }, signal),
    }));
  const run = () =>
    void act(async () => {
      // After an answer that was lost, the same press is the same change and is not made twice.
      const of = `${file.version} ${sql}`;
      if (sent.current.of !== of) sent.current = { of, key: crypto.randomUUID() };
      const answer = await api<components['schemas']['SqlChanged']>(
        'POST',
        spaceRoute(space, 'sql', 'exec'),
        {
          body: { file: file.id, base: file.version, statements: [{ sql }] },
          idempotencyKey: sent.current.key,
        },
      );
      setAsking(false);
      look.clear();
      await onSaved(
        t('page.data.sql.saved', {
          version: answer.version,
          count: answer.changed,
          n: answer.changed.toLocaleString(i18n.language),
        }),
      );
    });

  const answer = look.value?.answer;
  const rows = answer?.rows.map((cells, n) => ({ cells, n })) ?? [];
  return (
    <Card>
      <Section
        level={3}
        className={titled}
        title={t('page.data.sql.title')}
        description={t('page.data.sql.text')}
      >
        <CodeEditor
          label={t('page.data.sql.label')}
          language="sql"
          value={sql}
          onValueChange={setSql}
          labels={{ leave: t('page.data.edit.leaveKeys') }}
        />
        <div className="flex flex-wrap gap-2">
          <Button loading={look.busy} disabled={empty} onClick={read}>
            {t('page.data.sql.read')}
          </Button>
          {write && (
            <Button disabled={empty} onClick={() => setAsking(true)}>
              {t('page.data.sql.change')}
            </Button>
          )}
        </div>
        <Refused error={look.error} of="table" />
        {look.value && look.value.sql !== sql && (
          <p className="text-body text-warning">{t('page.data.sql.earlier')}</p>
        )}
        <p role="status" className="text-body text-text-muted">
          {answer &&
            t(answer.truncated ? 'page.data.sql.part' : 'page.data.sql.whole', {
              count: rows.length,
              n: rows.length.toLocaleString(i18n.language),
              version: answer.version,
            })}
        </p>
        {answer && rows.length > 0 && (
          <DataTable
            rows={rows}
            rowId={(row) => String(row.n)}
            empty={{ title: t('page.data.table.empty') }}
            labels={{ table: t('page.data.sql.answer') }}
            columns={answer.columns.map((name, n) => ({
              // By its place: an answer may have one name twice.
              id: `c${n}`,
              header: named(name, 60),
              cell: ({ row }: { row: { original: (typeof rows)[number] } }) => (
                <Cell value={row.original.cells[n] ?? null} />
              ),
            }))}
          />
        )}
        {asking && (
          <Dialog
            open
            onOpenChange={() => !busy && setAsking(false)}
            title={t('page.data.sql.askTitle')}
            description={t('page.data.sql.askText', { version: file.version })}
            labels={{ close: t('common.cancelClose') }}
            footer={
              <>
                <Button data-cancel disabled={busy} onClick={() => setAsking(false)}>
                  {t('common.cancel')}
                </Button>
                <Button variant="danger" loading={busy} {...ownPress(run)}>
                  {t('page.data.sql.run', { version: next })}
                </Button>
              </>
            }
          >
            <Refused error={error} of="table" />
            {codeOf(error) === 'version_conflict' && (
              <Button
                onClick={() => {
                  setAsking(false);
                  onAgain();
                }}
              >
                {t('page.data.file.again')}
              </Button>
            )}
          </Dialog>
        )}
      </Section>
    </Card>
  );
}
