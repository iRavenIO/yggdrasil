// One section in a drawer. What was typed stays through a refusal and through a change that somebody
// else made meanwhile.
import {
  Button,
  Drawer,
  Field,
  Input,
  MultiSelect,
  NumberInput,
  Select,
  Switch,
  TagInput,
  Textarea,
} from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../../api/client';
import { useGroups } from '../../../api/hooks/accounts';
import { useTemplateSteps, viewKeys, viewRoute } from '../../../api/hooks/muninn';
import type { AdminView, ViewChange } from '../../../api/hooks/muninn';
import { DialogBody } from '../../access/DialogForm';
import { useAct } from '../../access/useAct';
import { Columns } from './Columns';
import { bodyOf, changesOf, draftOf, kinds, languages, memoryKinds } from './draft';
import type { Draft, Texts } from './draft';
import { Preview } from './Preview';
import { useRefusal } from './refusal';
import { foldersOf, tablesOf } from './template';

interface EditorProps {
  /** None for a new section. */
  view?: AdminView | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function Editor({ view, readOnly, onClose }: EditorProps) {
  const { t } = useTranslation();
  const form = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => draftOf(view));
  const [read, setRead] = useState(view);
  const [sent, setSent] = useState<string[]>([]);
  const [version, setVersion] = useState(view?.version ?? 0);
  const [theirs, setTheirs] = useState(false);
  const { act, busy, error } = useAct();
  const refusal = useRefusal(theirs ? undefined : error, sent);
  const groups = useGroups();
  const steps = useTemplateSteps();
  const set = (more: Partial<Draft>) => setDraft((now) => ({ ...now, ...more }));

  const save = () =>
    void act(async () => {
      setTheirs(false);
      setSent(draft.columns.map((one) => one.name));
      try {
        if (view) {
          const change: ViewChange = { ...changesOf(draftOf(read), draft), version };
          await api<AdminView>('PATCH', viewRoute(view.id), { body: change });
        } else await api<AdminView>('POST', viewRoute(), { body: bodyOf(draft) });
      } catch (thrown) {
        if (view && thrown instanceof ApiError && thrown.code === 'version_conflict') {
          // The next save is made from what is there now: the member was told.
          const now = await api<AdminView>('GET', viewRoute(view.id));
          setVersion(now.version);
          setTheirs(true);
        }
        throw thrown;
      }
      await client.invalidateQueries({ queryKey: viewKeys });
      onClose();
    });

  const load = () =>
    void act(async () => {
      const now = await api<AdminView>('GET', viewRoute(view!.id));
      setDraft(draftOf(now));
      setRead(now);
      setVersion(now.version);
      setTheirs(false);
    });

  const tables = tablesOf(steps.data ?? []);
  const folders = foldersOf(steps.data ?? []);
  const { kind } = draft;
  const rows = kind === 'table' || kind === 'form';
  const table = tables.find((one) => one.file === draft.file && one.table === draft.table);
  const same = (all: string[]) => all.map((one) => ({ value: one, label: one }));
  // One that the template does not hold stays in its list, or it would be lost by looking.
  const among = (all: string[], one: string) =>
    same([...new Set(one ? [...all, one] : all)].sort());
  const texts = (field: 'title' | 'description') => {
    const all: Texts = draft[field];
    return languages.map((language) => (
      <Field
        key={language}
        label={t(`page.safeDesign.${field}In`, { language: language.toUpperCase() })}
        error={refusal.at(`${field}.${language}`)}
        wide
      >
        <Input
          value={all[language] ?? ''}
          onChange={(event) => set({ [field]: { ...all, [language]: event.target.value } })}
        />
      </Field>
    ));
  };
  // A template is known only for the member's own space.
  const fromTemplate = !draft.space && tables.length + folders.length > 0;
  const shownGroups = [
    ...(groups.data?.groups ?? []).map((one) => ({ value: one.id, label: one.name })),
    ...draft.groups
      .filter((id) => !groups.data?.groups.some((one) => one.id === id))
      .map((id) => ({ value: id, label: id })),
  ];

  // The fields that are drawn: a refusal of one of them stands beside it, any other at the end.
  const drawn = [
    ...languages.flatMap((one) => [`title.${one}`, `description.${one}`]),
    'icon',
    'kind',
    ...(kind !== 'memory' ? ['source.space'] : []),
    ...(kind === 'notes' || kind === 'files' ? ['source.folder'] : []),
    ...(rows ? ['source.file', 'source.table', 'config.columns', 'config.key'] : []),
    ...(kind === 'form' ? ['source.row'] : []),
    ...(kind === 'notes' ? ['config.sort', 'config.starter'] : []),
    ...(kind === 'files' ? ['config.types', 'config.max_mb'] : []),
    ...(kind === 'table' ? ['config.sort', 'config.page_size'] : []),
    ...(kind === 'memory'
      ? [
          'config.kinds',
          'config.group_by',
          ...draft.memory.flatMap((one) =>
            languages.map((language) => `config.labels.${one}.${language}`),
          ),
        ]
      : []),
    ...(draft.all ? [] : ['visible_to']),
    'min_template_version',
  ];
  const other = refusal.rest(drawn, rows ? draft.columns.map((one) => one.name) : []);

  return (
    <Drawer
      open
      onOpenChange={(open) => !open && onClose()}
      title={view ? t('page.safeDesign.editTitle') : t('page.safeDesign.newTitle')}
      labels={{ close: t('page.safeDesign.close') }}
      footer={
        <>
          <Button onClick={onClose}>{t('page.safeDesign.close')}</Button>
          {!readOnly && (
            <Button type="submit" form={form} variant="primary" loading={busy}>
              {theirs ? t('page.safeDesign.saveOver') : t('page.safeDesign.save')}
            </Button>
          )}
        </>
      }
    >
      <form
        id={form}
        noValidate
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!readOnly) save();
        }}
      >
        <DialogBody drawer>
          {theirs && (
            <div role="alert" className="flex min-w-0 flex-col items-start gap-2">
              <p className="text-body text-danger">{t('page.safeDesign.conflict')}</p>
              <Button onClick={load}>{t('page.safeDesign.takeTheirs')}</Button>
            </div>
          )}
          <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-4">
            {texts('title')}
            {texts('description')}
            <Field
              label={t('page.safeDesign.icon')}
              help={t('page.safeDesign.iconHelp')}
              error={refusal.at('icon')}
              wide
            >
              <Input value={draft.icon} onChange={(e) => set({ icon: e.target.value })} />
            </Field>
            <Field label={t('page.safeDesign.kind')} error={refusal.at('kind')} wide>
              <Select
                value={kind}
                onValueChange={(value) =>
                  set({ kind: kinds.find((one) => one === value) ?? kind, columns: [] })
                }
                options={kinds.map((one) => ({
                  value: one,
                  label: t(`page.safeDesign.kinds.${one}`),
                }))}
              />
            </Field>
            {kind !== 'memory' && (
              <Field
                label={t('page.safeDesign.space')}
                help={t('page.safeDesign.spaceHelp')}
                error={refusal.at('source.space')}
                wide
              >
                <Input value={draft.space} onChange={(e) => set({ space: e.target.value })} />
              </Field>
            )}
            {(kind === 'notes' || kind === 'files') && (
              <Field label={t('page.safeDesign.folder')} error={refusal.at('source.folder')} wide>
                {fromTemplate ? (
                  <Select
                    value={draft.folder}
                    onValueChange={(folder) => set({ folder })}
                    options={among(folders, draft.folder)}
                    labels={{ placeholder: t('common.choose') }}
                  />
                ) : (
                  <Input value={draft.folder} onChange={(e) => set({ folder: e.target.value })} />
                )}
              </Field>
            )}
            {rows && (
              <>
                <Field label={t('page.safeDesign.file')} error={refusal.at('source.file')} wide>
                  {fromTemplate ? (
                    <Select
                      value={draft.file}
                      onValueChange={(file) => set({ file, table: '', columns: [] })}
                      options={among(
                        tables.map((one) => one.file),
                        draft.file,
                      )}
                      labels={{ placeholder: t('common.choose') }}
                    />
                  ) : (
                    <Input value={draft.file} onChange={(e) => set({ file: e.target.value })} />
                  )}
                </Field>
                <Field label={t('page.safeDesign.table')} error={refusal.at('source.table')} wide>
                  {fromTemplate ? (
                    <Select
                      value={draft.table}
                      onValueChange={(name) => set({ table: name, columns: [] })}
                      options={among(
                        tables.filter((one) => one.file === draft.file).map((one) => one.table),
                        draft.table,
                      )}
                      labels={{ placeholder: t('common.choose') }}
                    />
                  ) : (
                    <Input value={draft.table} onChange={(e) => set({ table: e.target.value })} />
                  )}
                </Field>
              </>
            )}
            {kind === 'form' && (
              <Field
                label={t('page.safeDesign.row')}
                help={t('page.safeDesign.rowHelp')}
                error={refusal.at('source.row')}
                wide
              >
                <Input value={draft.row} onChange={(e) => set({ row: e.target.value })} />
              </Field>
            )}
            {kind === 'notes' && (
              <>
                <Field label={t('page.safeDesign.sort')} error={refusal.at('config.sort')} wide>
                  <Select
                    value={draft.sort}
                    onValueChange={(sort) => set({ sort: sort === 'changed' ? 'changed' : 'name' })}
                    options={['name', 'changed'].map((one) => ({
                      value: one,
                      label: t(`page.safeDesign.sorts.${one}`),
                    }))}
                  />
                </Field>
                <Field
                  label={t('page.safeDesign.starter')}
                  error={refusal.at('config.starter')}
                  wide
                >
                  <Textarea
                    value={draft.starter}
                    onChange={(e) => set({ starter: e.target.value })}
                  />
                </Field>
              </>
            )}
            {kind === 'files' && (
              <>
                <Field
                  label={t('page.safeDesign.types')}
                  help={t('page.safeDesign.typesHelp')}
                  error={refusal.at('config.types')}
                  wide
                >
                  <TagInput
                    value={draft.types}
                    onValueChange={(types) => set({ types })}
                    labels={{ remove: t('common.remove') }}
                  />
                </Field>
                <Field label={t('page.safeDesign.maxMb')} error={refusal.at('config.max_mb')} wide>
                  <NumberInput value={draft.maxMb} onValueChange={(maxMb) => set({ maxMb })} />
                </Field>
              </>
            )}
            {(kind === 'notes' || kind === 'files') && (
              <Switch
                label={t('page.safeDesign.subfolders')}
                checked={draft.subfolders}
                onCheckedChange={(subfolders) => set({ subfolders })}
              />
            )}
            {rows && (
              <>
                <Columns
                  columns={draft.columns}
                  known={table?.columns ?? []}
                  readOnly={readOnly}
                  onChange={(columns) => set({ columns })}
                  whole={refusal.at('config.columns')}
                  problem={refusal.column}
                />
                <Field
                  label={t('page.safeDesign.key')}
                  help={t('page.safeDesign.keyHelp')}
                  error={refusal.at('config.key')}
                  wide
                >
                  <Input value={draft.key} onChange={(e) => set({ key: e.target.value })} />
                </Field>
              </>
            )}
            {kind === 'table' && (
              <>
                <Field
                  label={t('page.safeDesign.sortColumn')}
                  error={refusal.at('config.sort')}
                  wide
                >
                  <Input
                    value={draft.sortColumn}
                    onChange={(e) => set({ sortColumn: e.target.value })}
                  />
                </Field>
                <Switch
                  label={t('page.safeDesign.descending')}
                  checked={draft.sortDir === 'desc'}
                  onCheckedChange={(on) => set({ sortDir: on ? 'desc' : 'asc' })}
                />
                <Field
                  label={t('page.safeDesign.pageSize')}
                  error={refusal.at('config.page_size')}
                  wide
                >
                  <NumberInput
                    value={draft.pageSize}
                    onValueChange={(pageSize) => set({ pageSize })}
                  />
                </Field>
              </>
            )}
            {kind === 'memory' && (
              <>
                <Field label={t('page.safeDesign.memory')} error={refusal.at('config.kinds')} wide>
                  <MultiSelect
                    options={same([...new Set([...memoryKinds, ...draft.memory])])}
                    value={draft.memory}
                    onValueChange={(memory) => set({ memory })}
                    labels={{ placeholder: t('common.choose'), remove: t('common.remove') }}
                  />
                </Field>
                {draft.memory.map((one) =>
                  languages.map((language) => (
                    <Field
                      key={`${one} ${language}`}
                      label={t('page.safeDesign.labelIn', {
                        name: one,
                        language: language.toUpperCase(),
                      })}
                      error={refusal.at(`config.labels.${one}.${language}`)}
                      wide
                    >
                      <Input
                        value={draft.labels[one]?.[language] ?? ''}
                        onChange={(e) =>
                          set({
                            labels: {
                              ...draft.labels,
                              [one]: { ...draft.labels[one], [language]: e.target.value },
                            },
                          })
                        }
                      />
                    </Field>
                  )),
                )}
                <Field
                  label={t('page.safeDesign.groupBy')}
                  error={refusal.at('config.group_by')}
                  wide
                >
                  <Select
                    value={draft.groupBy}
                    onValueChange={(by) => set({ groupBy: by === 'month' ? 'month' : 'kind' })}
                    options={['kind', 'month'].map((value) => ({
                      value,
                      label: t(`page.safeDesign.groupings.${value}`),
                    }))}
                  />
                </Field>
                <Switch
                  label={t('page.safeDesign.canAdd')}
                  checked={draft.canAdd}
                  onCheckedChange={(canAdd) => set({ canAdd })}
                />
              </>
            )}
            <Switch
              label={t('page.safeDesign.all')}
              checked={draft.all}
              onCheckedChange={(all) => set({ all })}
            />
            {!draft.all && (
              <Field
                label={t('page.safeDesign.groups')}
                help={t('page.safeDesign.groupsHelp')}
                error={refusal.at('visible_to')}
                wide
              >
                <MultiSelect
                  options={shownGroups}
                  value={draft.groups}
                  onValueChange={(chosen) => set({ groups: chosen })}
                  loading={groups.isPending}
                  labels={{ placeholder: t('common.choose'), remove: t('common.remove') }}
                />
              </Field>
            )}
            <Switch
              label={t('page.safeDesign.canEdit')}
              checked={draft.canEdit}
              onCheckedChange={(canEdit) => set({ canEdit })}
            />
            <Switch
              label={t('page.safeDesign.enabled')}
              checked={draft.enabled}
              onCheckedChange={(enabled) => set({ enabled })}
            />
            <Field
              label={t('page.safeDesign.minVersion')}
              help={t('page.safeDesign.minVersionHelp')}
              error={refusal.at('min_template_version')}
              wide
            >
              <NumberInput
                value={draft.minVersion}
                onValueChange={(minVersion) => set({ minVersion })}
              />
            </Field>
          </fieldset>
          {other && (
            <p role="alert" className="text-body text-danger wrap-anywhere">
              {other}
            </p>
          )}
          <Preview draft={draft} />
        </DialogBody>
      </form>
    </Drawer>
  );
}
