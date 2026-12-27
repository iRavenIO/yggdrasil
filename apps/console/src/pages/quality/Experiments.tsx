// The experiments: a dataset sent to a model, with the scores of its answers.
import {
  Button,
  Checkbox,
  DataTable,
  Field,
  Input,
  Link,
  MultiSelect,
  NumberInput,
  PageHeader,
  Select,
  State,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router';

import { errorLabels, shown } from '../../api/errors';
import { useNames } from '../../api/hooks/huginn';
import {
  make,
  useDatasets,
  useExperiments,
  useJudges,
  usePrompt,
  usePrompts,
} from '../../api/hooks/quality';
import type { Experiment } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { Caution, Failure, Quiet, When } from '../access/common';
import { FormDialog } from '../models/common';
import { Refusal, useFieldWords, useSave } from './common';
import Compare from './CompareExperiments';
import ExperimentPage from './Experiment';

export default function Experiments({ title }: { title: string }) {
  const { id } = useParams();
  const { pathname } = useLocation();
  if (id !== undefined) return <ExperimentPage key={id} id={id} />;
  return pathname.endsWith('/compare') ? <Compare /> : <List title={title} />;
}

export function Progress({ of }: { of: Experiment }) {
  const { t } = useTranslation();
  const word = t(`page.quality.experiments.state.${of.state}`);
  if (of.state === 'finished') return <State tone="success">{word}</State>;
  if (of.state === 'failed') return <State tone="danger">{word}</State>;
  return of.state === 'running' ? <State tone="info">{word}</State> : <Quiet>{word}</Quiet>;
}

const MOST = 5;

function List({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const list = useExperiments();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const rows = list.data?.pages.flatMap((page) => page.experiments) ?? [];
  const to = (id: string) => `/experiments/${encodeURIComponent(id)}`;
  const count = (value: number) => value.toLocaleString(i18n.language);
  const add = me.can('saga.evals.write') ? (
    <Button variant="primary" onClick={() => setOpen(true)}>
      {t('page.quality.experiments.add')}
    </Button>
  ) : undefined;
  const addFirst = me.can('saga.evals.write') && (
    <Button onClick={() => setOpen(true)}>{t('page.quality.experiments.add')}</Button>
  );
  const columns: ColumnDef<Experiment>[] = [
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
      id: 'state',
      header: t('page.catalogue.state'),
      onCard: 'state',
      cell: ({ row }) => <Progress of={row.original} />,
    },
    {
      id: 'done',
      header: t('page.quality.experiments.done'),
      align: 'end',
      cell: ({ row: { original: one } }) =>
        t('page.quality.experiments.of', { done: count(one.done), total: count(one.total) }),
    },
    {
      id: 'failed',
      header: t('page.quality.experiments.failed'),
      align: 'end',
      cell: ({ row }) => count(row.original.failed),
    },
    {
      id: 'made',
      header: t('page.quality.prompts.made'),
      wideOnly: true,
      cell: ({ row }) => <When at={row.original.created_at} />,
    },
    {
      id: 'compare',
      header: t('page.quality.experiments.compare'),
      cell: ({ row: { original: one } }) => (
        <Checkbox
          label={t('page.quality.experiments.choose', { name: one.name })}
          checked={chosen.includes(one.id)}
          disabled={!chosen.includes(one.id) && chosen.length >= MOST}
          onCheckedChange={(on) =>
            setChosen((all) =>
              on === true ? [...all, one.id] : all.filter((other) => other !== one.id),
            )
          }
        />
      ),
    },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.experiments.text')} actions={add} />
      {rows.length > 1 && (
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Button
            disabled={chosen.length < 2}
            onClick={() =>
              void navigate(`/experiments/compare?ids=${chosen.map(encodeURIComponent).join(',')}`)
            }
          >
            {t('page.quality.experiments.compareThem')}
          </Button>
          <span role="status" className="text-text-muted">
            {t('page.quality.experiments.chosen', { count: chosen.length, most: MOST })}
          </span>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        rowId={(one) => one.id}
        loading={list.isPending}
        {...(list.error && { error: shown(i18n, list.error) })}
        onRetry={() => void list.refetch()}
        hasMore={list.hasNextPage}
        onLoadMore={() => void list.fetchNextPage()}
        empty={{
          title: t('page.quality.experiments.empty'),
          text: t('page.quality.experiments.emptyText'),
          action: addFirst,
        }}
        labels={{
          table: title,
          loading: t('common.loading'),
          loadMore: t('common.loadMore'),
          error: { ...errorLabels(t), title: t('page.quality.experiments.notRead') },
        }}
      />
      {open && <Make onClose={() => setOpen(false)} onMade={(id) => void navigate(to(id))} />}
    </div>
  );
}

const NONE = '-';

function Make({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const { t } = useTranslation();
  const me = useMember();
  const save = useSave();
  const at = useFieldWords(save.error);
  const datasets = useDatasets();
  const judges = useJudges();
  const prompts = usePrompts();
  const names = useNames(me.can('huginn.catalog.read'));
  const [name, setName] = useState('');
  const [dataset, setDataset] = useState('');
  const [model, setModel] = useState('');
  const [prompt, setPrompt] = useState(NONE);
  const [version, setVersion] = useState('');
  const [temperature, setTemperature] = useState<number | null>(null);
  const [tokens, setTokens] = useState<number | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const hot = temperature !== null && (temperature < 0 || temperature > 2);
  const few = tokens !== null && (!Number.isInteger(tokens) || tokens < 1);
  const choose = { placeholder: t('common.choose') };
  const off = judges.data !== undefined && !judges.data.key_set;
  return (
    <FormDialog
      title={t('page.quality.experiments.add')}
      action={t('page.quality.experiments.start')}
      onClose={onClose}
      onSubmit={() =>
        save.run(async () => {
          const made = await make('experiments', {
            name: name.trim(),
            dataset,
            target: {
              name: model,
              ...(prompt !== NONE && { prompt: { name: prompt, version: Number(version) } }),
            },
            settings: {
              ...(temperature !== null && { temperature }),
              ...(tokens !== null && { max_tokens: tokens }),
            },
            judges: chosen,
          });
          onMade(made.id);
        })
      }
      blocked={
        !name.trim() || !dataset || !model || (prompt !== NONE && !version) || hot || few || off
      }
      side
    >
      {off ? (
        <Caution>{t('page.quality.noKey')}</Caution>
      ) : (
        <p className="text-text-muted">{t('page.quality.experiments.costs')}</p>
      )}
      <Field label={t('page.catalogue.name')} error={at('name')}>
        <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t('page.quality.experiments.dataset')} error={at('dataset')}>
        <Select
          value={dataset}
          onValueChange={setDataset}
          loading={datasets.isPending}
          labels={choose}
          options={(datasets.data ?? []).map((one) => ({ value: one.id, label: one.name }))}
        />
      </Field>
      <Field label={t('page.quality.experiments.model')} error={at('target')}>
        <Select
          value={model}
          onValueChange={setModel}
          loading={names.isPending}
          labels={choose}
          options={(names.data ?? []).map((one) => ({ value: one.name, label: one.name }))}
        />
      </Field>
      <Field
        label={t('page.quality.experiments.prompt')}
        help={t('page.quality.experiments.promptHelp')}
      >
        <Select
          value={prompt}
          onValueChange={(next) => {
            setPrompt(next);
            const newest = prompts.data?.find((one) => one.name === next)?.versions;
            setVersion(newest ? String(newest) : '');
          }}
          loading={prompts.isPending}
          options={[
            { value: NONE, label: t('page.quality.experiments.noPrompt') },
            ...(prompts.data ?? [])
              .filter((one) => one.versions > 0)
              .map((one) => ({ value: one.name, label: one.name })),
          ]}
        />
      </Field>
      {prompt !== NONE && (
        <PromptVersionField key={prompt} name={prompt} value={version} onChange={setVersion} />
      )}
      <Field
        label={t('page.quality.experiments.temperature')}
        error={hot ? t('page.quality.between', { min: 0, max: 2 }) : undefined}
      >
        <NumberInput value={temperature} step="any" onValueChange={setTemperature} />
      </Field>
      <Field
        label={t('page.quality.experiments.tokens')}
        error={few ? t('page.quality.atLeast', { min: 1 }) : undefined}
      >
        <NumberInput value={tokens} onValueChange={setTokens} />
      </Field>
      <Field label={t('nav.judges')} help={t('page.quality.experiments.judgesHelp')}>
        <MultiSelect
          value={chosen}
          onValueChange={setChosen}
          loading={judges.isPending}
          options={(judges.data?.judges ?? []).map((one) => ({ value: one.id, label: one.name }))}
          labels={{
            placeholder: t('common.controls.choose'),
            search: t('common.controls.search'),
            empty: t('common.controls.nothingFound'),
            options: t('common.controls.options'),
            remove: t('common.controls.remove'),
            none: t('common.controls.noneChosen'),
            count: (count) => t('common.controls.count', { count }),
          }}
        />
      </Field>
      <Failure error={datasets.error ?? names.error ?? prompts.error ?? judges.error} />
      <Refusal error={save.error} />
    </FormDialog>
  );
}

function PromptVersionField({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const page = usePrompt(name);
  return (
    <Field label={t('page.quality.experiments.promptVersion')}>
      <Select
        value={value}
        onValueChange={onChange}
        loading={page.isPending}
        options={(page.data?.versions ?? []).map((one) => ({
          value: String(one.version),
          label: t('page.quality.prompts.version', { version: one.version }),
        }))}
      />
    </Field>
  );
}
