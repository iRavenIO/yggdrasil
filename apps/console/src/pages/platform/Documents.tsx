// The documents of the installation: bytes that every signed-in user may read,
// such as the rules a company sets for an app. The page never shows what is in one.
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Field,
  FileDrop,
  PageHeader,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, apiBytes, ApiError } from '../../api/client';
import type { components } from '../../api/generated/odin';
import { PageState } from '../../shell/states';
import { useNameOf } from '../../shell/useNameOf';
import { Failure, Told, useSend, Wrong } from '../installer/common';
import { download } from '../meter/csv';
import { Moment, titled } from './Moment';

type Document = components['schemas']['Document'];

const base = '/odin/v1/documents';
const key = ['odin', 'documents'] as const;
const LARGEST = 256 * 1024;
const one = (name: string) => `${base}/${encodeURIComponent(name)}`;

export default function Documents({ title }: { title: string }) {
  const { t } = useTranslation();
  const documents = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<{ documents: Document[] }>('GET', base, { signal }),
  });
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.documents.text')} />
      <PageState
        query={documents}
        isEmpty={(data) => data.documents.length === 0}
        empty={{ title: t('page.documents.empty'), text: t('page.documents.emptyText') }}
      >
        {(data) =>
          data.documents.map((document) => <One key={document.name} document={document} />)
        }
      </PageState>
    </div>
  );
}

function One({ document }: { document: Document }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const { busy, error, last, send } = useSend();
  const [file, setFile] = useState<File>();
  const [conflict, setConflict] = useState(false);
  const [done, setDone] = useState('');
  const [open, setOpen] = useState(false);
  const { name, label, version, empty } = document;

  // The write builds on the version that this page shows. When another one came first, nothing is written.
  const write = (what: string, method: 'PUT' | 'DELETE', content?: File) =>
    send(what, async () => {
      setConflict(false);
      setDone('');
      try {
        await api<Document>(method, one(name), {
          headers: { 'If-Match': `"${version}"` },
          ...(content && {
            raw: {
              text: await content.arrayBuffer(),
              type: content.type || 'application/octet-stream',
            },
          }),
        });
        setFile(undefined);
        setDone(t(content ? 'page.documents.written' : 'page.documents.emptied'));
      } catch (thrown) {
        if (!(thrown instanceof ApiError && thrown.code === 'version_conflict')) throw thrown;
        setConflict(true);
      }
      await client.invalidateQueries({ queryKey: key });
    });
  const save = (of: Document) =>
    void send('download', async () => {
      const path = of.version === version ? one(name) : `${one(name)}/versions/${of.version}`;
      const { bytes } = await apiBytes(path);
      download(`${name}.${of.version}`, bytes);
    });

  return (
    <Card title={label} description={name} className={titled}>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="text-body">
          {version === 0
            ? t('page.documents.never')
            : t(empty ? 'page.documents.none' : 'page.documents.has', {
                version,
                size: document.size.toLocaleString(i18n.language),
              })}{' '}
          {document.updated_at && <Moment at={document.updated_at} />}
        </p>
        <Field label={t('page.documents.file')} help={t('page.documents.fileHelp')}>
          <FileDrop
            maxBytes={LARGEST}
            loading={busy === 'write'}
            locale={i18n.language}
            onFiles={([picked]) => {
              setFile(picked);
              setDone('');
            }}
          />
        </Field>
        {conflict && <Wrong>{t('page.documents.conflict')}</Wrong>}
        {error && last !== 'empty' && <Failure error={error} />}
        {done && (
          <Told tone="success" word={t('page.documents.done')}>
            {done}
          </Told>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-md:*:grow">
          <Button
            variant="primary"
            disabled={!file || busy !== undefined}
            loading={busy === 'write'}
            onClick={() => void write('write', 'PUT', file)}
          >
            {t('page.documents.write')}
          </Button>
          {!empty && version > 0 && (
            <Button
              loading={busy === 'download'}
              disabled={busy !== undefined}
              onClick={() => save(document)}
            >
              {t('page.documents.download')}
            </Button>
          )}
          {version > 0 && (
            <Button aria-expanded={open} onClick={() => setOpen(!open)}>
              {t(open ? 'page.documents.hideVersions' : 'page.documents.versions')}
            </Button>
          )}
          {!empty && version > 0 && (
            <ConfirmDialog
              title={t('page.documents.remove')}
              description={t('page.documents.removeText')}
              name={name}
              trigger={<Button variant="danger">{t('page.documents.remove')}</Button>}
              onConfirm={() => write('empty', 'DELETE')}
              labels={{
                prompt: (wanted) => t('common.typeToConfirm', { name: wanted }),
                confirm: t('page.documents.remove'),
                cancel: t('common.cancel'),
                close: t('common.close'),
              }}
            />
          )}
        </div>
        {error && last === 'empty' && <Failure error={error} />}
        {open && <Versions document={document} onSave={save} />}
      </div>
    </Card>
  );
}

function Versions({ document, onSave }: { document: Document; onSave: (of: Document) => void }) {
  const { t, i18n } = useTranslation();
  const versions = useQuery({
    queryKey: [...key, document.name, document.version],
    queryFn: ({ signal }) =>
      api<{ versions: Document[] }>('GET', `${one(document.name)}/versions`, { signal }),
  });
  const nameOf = useNameOf((versions.data?.versions ?? []).map((of) => of.updated_by ?? undefined));
  const columns: ColumnDef<Document>[] = [
    {
      id: 'version',
      header: t('page.documents.version'),
      cell: ({ row }) => row.original.version,
      onCard: 'title',
    },
    {
      id: 'when',
      header: t('page.documents.when'),
      cell: ({ row }) => row.original.updated_at && <Moment at={row.original.updated_at} />,
    },
    {
      id: 'who',
      header: t('page.documents.who'),
      cell: ({ row }) => <bdi>{nameOf.said(row.original.updated_by ?? '')}</bdi>,
    },
    {
      id: 'size',
      header: t('page.documents.size'),
      align: 'end',
      cell: ({ row }) =>
        row.original.empty
          ? t('page.documents.nothing')
          : t('page.documents.bytes', { size: row.original.size.toLocaleString(i18n.language) }),
    },
    {
      id: 'get',
      header: t('page.documents.download'),
      align: 'end',
      onCard: 'plain',
      cell: ({ row: { original: of } }) =>
        !of.empty && (
          <Button
            aria-label={t('page.documents.downloadOf', { version: of.version })}
            onClick={() => onSave(of)}
          >
            {t('page.documents.download')}
          </Button>
        ),
    },
  ];
  return (
    <PageState query={versions} isEmpty={() => false} empty={{ title: '', text: '' }}>
      {(data) => (
        <DataTable
          columns={columns}
          rows={data.versions}
          rowId={(of) => String(of.version)}
          empty={{ title: t('page.documents.nothing') }}
          labels={{ table: t('page.documents.versionsOf', { name: document.label }) }}
        />
      )}
    </PageState>
  );
}
