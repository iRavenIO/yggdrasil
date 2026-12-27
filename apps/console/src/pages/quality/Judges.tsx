// The judges: models that give a score to a share of the calls. Without a key for them they are off.
import {
  Button,
  DataTable,
  Field,
  Input,
  PageHeader,
  Select,
  Switch,
  Textarea,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNames } from '../../api/hooks/huginn';
import { change, make, remove, tryJudge, useConfigs, useJudges } from '../../api/hooks/quality';
import type { Judge, Value } from '../../api/hooks/quality';
import { traceId } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { Caution, Facts, Failure, OnOff, Quiet } from '../access/common';
import { FormDialog } from '../models/common';
import {
  Delete,
  FilterFields,
  Percent,
  percentWrong,
  Refusal,
  useFieldWords,
  useFilterWords,
  useSave,
  useValue,
} from './common';

export default function Judges({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const may = me.can('saga.evals.write');
  const mayTry = may && me.can('saga.content.read');
  const judges = useJudges();
  const configs = useConfigs();
  const words = useFilterWords();
  const [open, setOpen] = useState<Judge | 'new'>();
  const [trying, setTrying] = useState<Judge>();
  const add = may ? (
    <Button variant="primary" onClick={() => setOpen('new')}>
      {t('page.quality.judges.add')}
    </Button>
  ) : undefined;
  const addFirst = may && (
    <Button onClick={() => setOpen('new')}>{t('page.quality.judges.add')}</Button>
  );
  const paused = (one: Judge) =>
    one.paused_until !== null && Date.parse(one.paused_until) > Date.now();
  const columns: ColumnDef<Judge>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => <bdi className="font-semibold">{row.original.name}</bdi>,
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      onCard: 'state',
      cell: ({ row: { original: one } }) =>
        one.enabled && paused(one) ? (
          <Quiet>{t('page.quality.judges.paused')}</Quiet>
        ) : (
          <OnOff on={one.enabled} />
        ),
    },
    {
      id: 'gives',
      header: t('page.quality.judges.gives'),
      cut: true,
      cell: ({ row: { original: one } }) =>
        configs.data?.find((config) => config.id === one.config)?.name ?? one.config,
    },
    {
      id: 'model',
      header: t('page.quality.judges.model'),
      cut: true,
      cell: ({ row }) => <bdi>{row.original.model_name}</bdi>,
    },
    {
      id: 'takes',
      header: t('page.quality.takes'),
      cut: true,
      wideOnly: true,
      cell: ({ row: { original: one } }) =>
        t('page.quality.share', { percent: one.sample_percent, of: words(one.filter) }),
    },
  ];
  if (may) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      align: 'end',
      cell: ({ row: { original: one } }) => (
        <span className="inline-flex flex-wrap justify-end gap-2">
          {mayTry && (
            <Button
              variant="quiet"
              aria-label={t('page.quality.judges.tryOf', { name: one.name })}
              onClick={() => setTrying(one)}
            >
              {t('page.quality.judges.try')}
            </Button>
          )}
          <Button
            variant="quiet"
            aria-label={t('page.quality.editOf', { name: one.name })}
            onClick={() => setOpen(one)}
          >
            {t('page.catalogue.edit')}
          </Button>
          <Delete
            name={one.name}
            text={t('page.quality.judges.deleteText')}
            onDelete={() => remove('judges', one.id)}
          />
        </span>
      ),
    });
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.judges.text')} actions={add} />
      {judges.data && !judges.data.key_set && <Caution>{t('page.quality.noKey')}</Caution>}
      <PageState
        query={judges}
        isEmpty={(all) => all.judges.length === 0}
        empty={{
          title: t('page.quality.judges.empty'),
          text: t('page.quality.judges.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.quality.judges.notRead')}
      >
        {(all) => (
          <DataTable
            columns={columns}
            rows={all.judges}
            rowId={(one) => one.id}
            empty={{ title: t('page.quality.judges.empty') }}
            labels={{ table: title }}
          />
        )}
      </PageState>
      {open && (
        <JudgeForm {...(open !== 'new' && { stored: open })} onClose={() => setOpen(undefined)} />
      )}
      {trying && <Try judge={trying} onClose={() => setTrying(undefined)} />}
    </div>
  );
}

function JudgeForm({ stored, onClose }: { stored?: Judge; onClose: () => void }) {
  const { t } = useTranslation();
  const me = useMember();
  const save = useSave();
  const at = useFieldWords(save.error);
  const configs = useConfigs();
  const names = useNames(me.can('huginn.catalog.read'));
  const [name, setName] = useState(stored?.name ?? '');
  const [model, setModel] = useState(stored?.model_name ?? '');
  const [instruction, setInstruction] = useState(stored?.instruction ?? '');
  const [config, setConfig] = useState(stored?.config ?? '');
  const [filter, setFilter] = useState(stored?.filter ?? {});
  const [percent, setPercent] = useState<number | null>(stored?.sample_percent ?? 10);
  const [enabled, setEnabled] = useState(stored?.enabled ?? false);
  const known = (names.data ?? []).map((one) => one.name);
  const body = {
    name: name.trim(),
    model_name: model,
    instruction: instruction.trim(),
    config,
    filter,
    sample_percent: percent ?? 0,
    enabled,
  };
  return (
    <FormDialog
      title={t(stored ? 'page.quality.judges.edit' : 'page.quality.judges.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={() =>
        save.run(() =>
          stored
            ? change('judges', stored.id, { version: stored.version, ...body })
            : make('judges', body),
        )
      }
      blocked={!body.name || !model || !body.instruction || !config || percentWrong(percent)}
      side
    >
      <Field label={t('page.catalogue.name')} error={at('name')}>
        <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t('page.quality.judges.model')} error={at('model_name')}>
        <Select
          value={model}
          onValueChange={setModel}
          loading={names.isPending}
          labels={{ placeholder: t('common.choose') }}
          options={[...new Set([...(model ? [model] : []), ...known])].map((value) => ({
            value,
            label: value,
          }))}
        />
      </Field>
      <Field
        label={t('page.quality.judges.gives')}
        help={configs.data?.length === 0 ? t('page.quality.scores.emptyText') : undefined}
        error={at('config')}
      >
        <Select
          value={config}
          onValueChange={setConfig}
          loading={configs.isPending}
          labels={{ placeholder: t('common.choose') }}
          options={(configs.data ?? []).map((one) => ({ value: one.id, label: one.name }))}
        />
      </Field>
      <Failure error={configs.error ?? names.error} />
      <Field
        label={t('page.quality.judges.instruction')}
        help={t('page.quality.judges.instructionHelp')}
        error={at('instruction')}
      >
        <Textarea rows={6} value={instruction} onChange={(e) => setInstruction(e.target.value)} />
      </Field>
      <Percent value={percent} onChange={setPercent} help={t('page.quality.judges.percentHelp')} />
      <FilterFields value={filter} onChange={setFilter} />
      <Switch label={t('page.catalogue.enabled')} checked={enabled} onCheckedChange={setEnabled} />
      <Refusal error={save.error} />
    </FormDialog>
  );
}

/** Lets a judge look at one step of a trace. Nothing is stored. */
function Try({ judge, onClose }: { judge: Judge; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSave();
  const say = useValue();
  const [trace, setTrace] = useState('');
  const [span, setSpan] = useState('');
  const [answer, setAnswer] = useState<{ name: string; value: Value; reason: string }>();
  const ready = traceId(trace.trim()) && traceId(span.trim());
  return (
    <FormDialog
      title={t('page.quality.judges.tryOf', { name: judge.name })}
      action={t('page.quality.judges.try')}
      tries
      onClose={onClose}
      // The dialog stays, with the answer.
      onSubmit={async () => {
        setAnswer(undefined);
        await save.run(async () => {
          setAnswer(await tryJudge(judge.id, trace.trim(), span.trim()));
        });
        return false;
      }}
      blocked={!ready}
    >
      <p className="text-text-muted">{t('page.quality.judges.tryText')}</p>
      <Field label={t('page.quality.judges.trace')}>
        <Input value={trace} maxLength={64} onChange={(e) => setTrace(e.target.value)} />
      </Field>
      <Field label={t('page.quality.judges.span')}>
        <Input value={span} maxLength={64} onChange={(e) => setSpan(e.target.value)} />
      </Field>
      <div role="status">
        {answer && (
          <Facts
            single
            of={[
              [answer.name, say(answer.value)],
              [t('page.quality.judges.reason'), answer.reason],
            ]}
          />
        )}
      </div>
      <Refusal error={save.error} />
    </FormDialog>
  );
}
