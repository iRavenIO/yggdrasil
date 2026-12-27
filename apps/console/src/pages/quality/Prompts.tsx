// The prompts that programs ask for by name, with the version each label names.
import { Button, DataTable, Field, Input, Link, PageHeader, Radio } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { makePrompt, promptName, usePrompts } from '../../api/hooks/quality';
import type { Prompt } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { When } from '../access/common';
import { FormDialog } from '../models/common';
import { Refusal, useFieldWords, useSave } from './common';
import { LabelBadge } from './LabelBadge';
import PromptPage from './Prompt';

export default function Prompts({ title }: { title: string }) {
  const { name } = useParams();
  return name === undefined ? <List title={title} /> : <PromptPage key={name} name={name} />;
}

const kinds = ['chat', 'text'] as const;

function List({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const prompts = usePrompts();
  const [open, setOpen] = useState(false);
  const to = (name: string) => `/prompts/${encodeURIComponent(name)}`;
  const add = me.can('saga.evals.write') ? (
    <Button variant="primary" onClick={() => setOpen(true)}>
      {t('page.quality.prompts.add')}
    </Button>
  ) : undefined;
  const addFirst = me.can('saga.evals.write') && (
    <Button onClick={() => setOpen(true)}>{t('page.quality.prompts.add')}</Button>
  );
  const columns: ColumnDef<Prompt>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => (
        <Link asChild>
          <RouterLink className="font-semibold" to={to(row.original.name)}>
            <bdi>{row.original.name}</bdi>
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'kind',
      header: t('page.quality.prompts.kind'),
      cell: ({ row }) => t(`page.quality.prompts.kinds.${row.original.kind}`),
    },
    {
      id: 'labels',
      header: t('page.quality.prompts.labels'),
      cell: ({ row: { original: one } }) =>
        one.versions === 0 ? (
          <span className="text-text-muted">{t('page.quality.prompts.noVersion')}</span>
        ) : (
          <span className="inline-flex min-w-0 flex-wrap gap-2">
            {Object.entries(one.labels).map(([label, version]) => (
              <LabelBadge key={label}>
                {t('page.quality.prompts.labelAt', { label, version })}
              </LabelBadge>
            ))}
          </span>
        ),
    },
    {
      id: 'made',
      header: t('page.quality.prompts.made'),
      wideOnly: true,
      cell: ({ row }) => <When at={row.original.created_at} />,
    },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.prompts.text')} actions={add} />
      <PageState
        query={prompts}
        isEmpty={(all) => all.length === 0}
        empty={{
          title: t('page.quality.prompts.empty'),
          text: t('page.quality.prompts.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.quality.prompts.notRead')}
      >
        {(all) => (
          <DataTable
            columns={columns}
            rows={all}
            rowId={(one) => one.name}
            onRowOpen={(one) => void navigate(to(one.name))}
            empty={{ title: t('page.quality.prompts.empty') }}
            labels={{ table: title }}
          />
        )}
      </PageState>
      {open && <Make onClose={() => setOpen(false)} onMade={(name) => void navigate(to(name))} />}
    </div>
  );
}

function Make({ onClose, onMade }: { onClose: () => void; onMade: (name: string) => void }) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Prompt['kind']>('chat');
  return (
    <FormDialog
      title={t('page.quality.prompts.add')}
      action={t('page.quality.make')}
      onClose={onClose}
      onSubmit={async () => {
        const done = await save.run(() => makePrompt({ name, kind }));
        if (done) onMade(name);
        return done;
      }}
      blocked={!promptName(name)}
    >
      <Field
        label={t('page.catalogue.name')}
        help={t('page.quality.prompts.nameHelp')}
        error={name && !promptName(name) ? t('page.quality.prompts.nameWrong') : at('name')}
      >
        <Input
          value={name}
          maxLength={63}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t('page.quality.prompts.kind')} help={t('page.quality.prompts.kindHelp')}>
        <Radio
          value={kind}
          onValueChange={(next) => setKind(kinds.find((one) => one === next) ?? kind)}
          options={kinds.map((value) => ({
            value,
            label: t(`page.quality.prompts.kinds.${value}`),
          }))}
        />
      </Field>
      <Refusal error={save.error} />
    </FormDialog>
  );
}
