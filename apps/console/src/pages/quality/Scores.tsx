// The scores that may be given: their names, their kind of value and their bounds.
import {
  Button,
  DataTable,
  Field,
  Input,
  NumberInput,
  PageHeader,
  Select,
  TagInput,
  Textarea,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { change, make, remove, useConfigs } from '../../api/hooks/quality';
import type { ScoreConfig } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { FormDialog } from '../models/common';
import { Delete, Refusal, useFieldWords, useSave } from './common';

const types = ['number', 'category', 'boolean'] as const;

export default function Scores({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const may = me.can('saga.evals.write');
  const configs = useConfigs();
  const [open, setOpen] = useState<ScoreConfig | 'new'>();
  const add = may ? (
    <Button variant="primary" onClick={() => setOpen('new')}>
      {t('page.quality.scores.add')}
    </Button>
  ) : undefined;
  const addFirst = may && (
    <Button onClick={() => setOpen('new')}>{t('page.quality.scores.add')}</Button>
  );
  const values = (one: ScoreConfig) => {
    if (one.type === 'category') return one.categories.join(', ');
    if (one.type === 'boolean') return t('page.quality.yesNo');
    const { min, max } = one;
    if (min !== null && max !== null) return t('page.quality.between', { min, max });
    if (min !== null) return t('page.quality.atLeast', { min });
    return max !== null ? t('page.quality.atMost', { max }) : t('page.quality.anyNumber');
  };
  const columns: ColumnDef<ScoreConfig>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => <bdi className="font-semibold">{row.original.name}</bdi>,
    },
    {
      id: 'type',
      header: t('page.quality.type'),
      cell: ({ row }) => t(`page.quality.types.${row.original.type}`),
    },
    {
      id: 'values',
      header: t('page.quality.values'),
      cut: true,
      cell: ({ row }) => values(row.original),
    },
    {
      id: 'description',
      header: t('page.quality.description'),
      cut: true,
      wideOnly: true,
      cell: ({ row }) =>
        row.original.description || <span className="text-text-3">{t('common.dash')}</span>,
    },
  ];
  if (may) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      align: 'end',
      cell: ({ row: { original: one } }) => (
        <span className="inline-flex flex-wrap justify-end gap-2">
          <Button
            aria-label={t('page.quality.editOf', { name: one.name })}
            onClick={() => setOpen(one)}
          >
            {t('page.catalogue.edit')}
          </Button>
          <Delete
            name={one.name}
            text={t('page.quality.scores.deleteText')}
            onDelete={() => remove('score-configs', one.id)}
          />
        </span>
      ),
    });
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.scores.text')} actions={add} />
      <PageState
        query={configs}
        isEmpty={(all) => all.length === 0}
        empty={{
          title: t('page.quality.scores.empty'),
          text: t('page.quality.scores.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.quality.scores.notRead')}
      >
        {(all) => (
          <DataTable
            columns={columns}
            rows={all}
            rowId={(one) => one.id}
            empty={{ title: t('page.quality.scores.empty') }}
            labels={{ table: title }}
          />
        )}
      </PageState>
      {open && (
        <Editor {...(open !== 'new' && { stored: open })} onClose={() => setOpen(undefined)} />
      )}
    </div>
  );
}

function Editor({ stored, onClose }: { stored?: ScoreConfig; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const [name, setName] = useState(stored?.name ?? '');
  const [type, setType] = useState(stored?.type ?? 'category');
  const [min, setMin] = useState(stored?.min ?? null);
  const [max, setMax] = useState(stored?.max ?? null);
  const [categories, setCategories] = useState(stored?.categories ?? []);
  const [description, setDescription] = useState(stored?.description ?? '');
  const crossed = min !== null && max !== null && min >= max;
  const blocked =
    !name.trim() ||
    (type === 'category' && categories.length === 0) ||
    (type === 'number' && crossed);
  const send = () => {
    const unbounded = [
      ...(stored?.min != null && min === null ? ['min'] : []),
      ...(stored?.max != null && max === null ? ['max'] : []),
    ];
    const body = {
      name: name.trim(),
      type,
      description: description.trim(),
      ...(type === 'number' && {
        ...(min !== null && { min }),
        ...(max !== null && { max }),
        // In a change "nothing" means "as it was", so a bound that goes is named.
        ...(stored?.type === 'number' && unbounded.length > 0 && { unbounded }),
      }),
      ...(type === 'category' && { categories }),
    };
    return save.run(() =>
      stored
        ? change('score-configs', stored.id, { version: stored.version, ...body })
        : make('score-configs', body),
    );
  };
  return (
    <FormDialog
      title={t(stored ? 'page.quality.scores.edit' : 'page.quality.scores.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={send}
      blocked={blocked}
      side
    >
      <Field label={t('page.catalogue.name')} error={at('name')}>
        <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field
        label={t('page.quality.type')}
        help={stored?.scored ? t('page.quality.scores.typeStays') : undefined}
        error={at('type')}
      >
        <Select
          value={type}
          disabled={stored?.scored ?? false}
          onValueChange={(next) => setType(types.find((one) => one === next) ?? type)}
          options={types.map((value) => ({ value, label: t(`page.quality.types.${value}`) }))}
        />
      </Field>
      {type === 'number' && (
        <>
          <Field label={t('page.quality.min')} error={at('min')}>
            <NumberInput value={min} step="any" onValueChange={setMin} />
          </Field>
          <Field
            label={t('page.quality.max')}
            error={crossed ? t('page.quality.crossed') : at('max')}
          >
            <NumberInput value={max} step="any" onValueChange={setMax} />
          </Field>
        </>
      )}
      {type === 'category' && (
        <Field
          label={t('page.quality.categories')}
          help={t('page.quality.categoriesHelp')}
          error={at('categories')}
        >
          <TagInput
            value={categories}
            onValueChange={setCategories}
            labels={{
              remove: t('common.controls.remove'),
              duplicate: t('common.controls.duplicate'),
              empty: t('common.none'),
            }}
          />
        </Field>
      )}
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
