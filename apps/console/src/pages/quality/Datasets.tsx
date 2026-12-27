// The datasets: named lists of questions with the answers one expects.
import { Button, DataTable, Field, Input, Link, PageHeader, Textarea } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { change, make, useDatasets } from '../../api/hooks/quality';
import type { Dataset } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { FormDialog } from '../models/common';
import { Refusal, useFieldWords, useSave } from './common';
import DatasetPage from './Dataset';

export default function Datasets({ title }: { title: string }) {
  const { id } = useParams();
  return id === undefined ? <List title={title} /> : <DatasetPage key={id} id={id} />;
}

function List({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const datasets = useDatasets();
  const [open, setOpen] = useState(false);
  const to = (id: string) => `/datasets/${encodeURIComponent(id)}`;
  const add = me.can('saga.evals.write') ? (
    <Button variant="primary" onClick={() => setOpen(true)}>
      {t('page.quality.datasets.add')}
    </Button>
  ) : undefined;
  const addFirst = me.can('saga.evals.write') && (
    <Button onClick={() => setOpen(true)}>{t('page.quality.datasets.add')}</Button>
  );
  const columns: ColumnDef<Dataset>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => (
        <Link asChild>
          <RouterLink className="font-semibold" to={to(row.original.id)}>
            <bdi>{row.original.name}</bdi>
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'description',
      header: t('page.quality.description'),
      cut: true,
      cell: ({ row }) =>
        row.original.description || <span className="text-text-3">{t('common.dash')}</span>,
    },
    {
      id: 'items',
      header: t('page.quality.datasets.items'),
      align: 'end',
      cell: ({ row }) => row.original.items.toLocaleString(i18n.language),
    },
    {
      id: 'version',
      header: t('page.quality.datasets.version'),
      align: 'end',
      cell: ({ row }) => row.original.version.toLocaleString(i18n.language),
    },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.datasets.text')} actions={add} />
      <PageState
        query={datasets}
        isEmpty={(all) => all.length === 0}
        empty={{
          title: t('page.quality.datasets.empty'),
          text: t('page.quality.datasets.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.quality.datasets.notRead')}
      >
        {(all) => (
          <DataTable
            columns={columns}
            rows={all}
            rowId={(one) => one.id}
            onRowOpen={(one) => void navigate(to(one.id))}
            empty={{ title: t('page.quality.datasets.empty') }}
            labels={{ table: title }}
          />
        )}
      </PageState>
      {open && <DatasetForm onClose={() => setOpen(false)} />}
    </div>
  );
}

export function DatasetForm({ stored, onClose }: { stored?: Dataset; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const [name, setName] = useState(stored?.name ?? '');
  const [description, setDescription] = useState(stored?.description ?? '');
  const body = { name: name.trim(), description: description.trim() };
  return (
    <FormDialog
      title={t(stored ? 'page.quality.datasets.edit' : 'page.quality.datasets.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={() =>
        save.run(() =>
          stored
            ? change('datasets', stored.id, { version: stored.edit_version, ...body })
            : make('datasets', body),
        )
      }
      blocked={!name.trim()}
    >
      <Field label={t('page.catalogue.name')} error={at('name')}>
        <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t('page.quality.description')} error={at('description')}>
        <Textarea
          value={description}
          maxLength={2000}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Refusal error={save.error} />
    </FormDialog>
  );
}
