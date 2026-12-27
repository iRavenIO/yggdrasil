// One guard, new or stored, with what it would do beside it. A new one only watches.
import {
  Card,
  Checkbox,
  EffectPanel,
  Field,
  Input,
  MultiSelect,
  NumberInput,
  PageHeader,
  Select,
  Switch,
  Textarea,
} from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { detail, errorText } from '../../api/errors';
import { change, create, useGuards, useNames, useRefresh } from '../../api/hooks/huginn';
import type { Guard, Name } from '../../api/hooks/huginn';
import { Changes, useDraft } from '../../shell/editing';
import type { Stored } from '../../shell/editing';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { TodayUse } from '../../shell/TodayUse';
import { Caution } from '../access/common';
import { Refusal, useFieldError } from './common';
import { useMember } from '../../auth/useMember';
import { IdleBar, besideBar } from './IdleBar';
import {
  body,
  chunkWarnings,
  detectors,
  missing,
  newDraft,
  readGuard,
  sends,
  untitled,
} from './guard';
import type { Draft } from './guard';
import { TryPast } from './TryPast';

export default function GuardEditor({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const guards = useGuards(id !== undefined);
  const names = useNames();
  if (id === undefined)
    return (
      <Editor title={title} names={names.data ?? []} stored={{ version: 0, value: newDraft }} />
    );
  const asked = (['mask', 'refuse'] as const).find((one) => one === params.get('action'));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* A page has its heading also while the object is read, and when it cannot be. */}
      {!guards.data && <PageHeader title={title} />}
      <PageState
        query={guards}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.guards.notRead')}
      >
        {(all) => {
          const guard = all.find((one) => one.id === id);
          const value = guard && readGuard(guard);
          if (!guard)
            return <Missing back="/guards" title={title} text={t('page.catalogue.notHere')} />;
          // A guard that cannot be read is never written.
          if (!value)
            return <Missing back="/guards" title={title} text={t('page.guards.unreadable')} />;
          return (
            <Editor
              key={guard.id}
              title={title}
              opened={guard}
              names={names.data ?? []}
              {...(asked && { prefill: { action: asked } })}
              stored={{ version: guard.version, value }}
            />
          );
        }}
      </PageState>
    </div>
  );
}

/** A guard that asks a model never masks. */
const acts = (one: Draft) =>
  one.kind === 'model' && one.action === 'mask' ? 'refuse' : one.action;

function Editor({
  title,
  opened,
  names,
  stored,
  prefill,
}: {
  title: string;
  opened?: Guard;
  names: Name[];
  stored: Stored<Draft>;
  prefill?: Partial<Draft>;
}) {
  const member = useMember();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const editing = useDraft(stored, prefill);
  const draft = editing.value;
  const [error, setError] = useState<unknown>();
  const at = useFieldError(error);
  const [open, setOpen] = useState<string[]>([]);
  const set = (part: Partial<Draft>) => {
    editing.set({ ...draft, ...part });
    setOpen([]);
  };
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.guards.${key}`, values ?? {});
  const need = (key: string) => (open.includes(key) ? w(key) : undefined);
  const select = <T extends string>(values: readonly T[], label: (value: T) => string) =>
    values.map((value) => ({ value, label: label(value) }));
  const pick = <T extends string>(values: readonly T[], chosen: string) =>
    values.find((one) => one === chosen) ?? values[0]!;
  const actions =
    draft.kind === 'model' ? (['refuse', 'flag'] as const) : (['mask', 'refuse', 'flag'] as const);
  const action = acts(draft);
  // The service names a part of the config, not one field of this form.
  const config =
    error instanceof ApiError && detail(error.details, 'field').startsWith('config')
      ? errorText(i18n, error)
      : undefined;

  const applies = (one: Draft) => one.names.map((id) => names.find((n) => n.id === id)?.name ?? id);
  const where = (one: Draft) => (one.names.length ? applies(one).join(', ') : w('allNames'));
  const detected = (one: Draft, found: Draft['detectors'][number]) => {
    if (found === 'max_chars') return w('maxOf', { max: one.max });
    const list = found === 'words' ? one.words : found === 'regex' ? one.patterns : '';
    const said = w(`detector_${found}`);
    return list ? `${said} (${list.split('\n').join(', ')})` : said;
  };
  const looks = (one: Draft) =>
    one.kind === 'model'
      ? [w('asks', { name: one.model }), one.instruction, w(`onError_${one.on_error}`)].join('; ')
      : one.detectors.map((found) => detected(one, found)).join(', ');

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${besideBar}`}>
      {opened ? (
        <ObjectHeader
          list={{ to: '/guards', label: t('nav.guards') }}
          id={opened.id}
          name={opened.title}
        />
      ) : (
        <ObjectHeader list={{ to: '/guards', label: t('nav.guards') }} name={w('add')} />
      )}
      <EffectPanel
        title={t('change.effect')}
        effect={
          <>
            <p className="text-lead font-semibold wrap-anywhere">
              {w(
                !draft.enabled
                  ? 'doesOff'
                  : action === 'flag' && draft.kind === 'model'
                    ? 'does_flagModel'
                    : `does_${action}`,
              )}
            </p>
            <p className="text-body wrap-anywhere">
              <bdi>
                {draft.names.length ? w('appliesTo', { names: where(draft) }) : w('appliesAll')}
              </bdi>
            </p>
            <TodayUse names={draft.names.length ? applies(draft) : undefined} />
            {/* Past calls are what Saga kept. */}
            {member.isOn('saga') && (
              <TryPast
                what="guard"
                saved={opened && { id: opened.id, version: stored.version }}
                draft={untitled(body(draft))}
                chosen={draft.names.length > 0}
                notes={draft.enabled ? [] : [t('page.past.guardOff')]}
                limits={[
                  t('page.past.kept_guard'),
                  ...(draft.stage === 'output' && draft.stream_mode === 'chunk'
                    ? [t('page.past.chunk')]
                    : []),
                ]}
                model={draft.kind === 'model' ? draft.model : undefined}
                ready={() => {
                  // A title is not needed for a try.
                  const wanting = missing(draft).filter((key) => key !== 'needTitle');
                  setOpen(wanting);
                  return wanting.length === 0;
                }}
              />
            )}
          </>
        }
      >
        <Card>
          <form
            aria-label={title}
            className="flex min-w-0 flex-col gap-4"
            noValidate
            onSubmit={(event) => event.preventDefault()}
          >
            <Field label={w('title')} error={need('needTitle') ?? at('title')}>
              <Input
                value={draft.title}
                maxLength={200}
                onChange={(e) => set({ title: e.target.value })}
              />
            </Field>
            <Field label={w('kind')} error={at('kind')}>
              <Select
                value={draft.kind}
                onValueChange={(v) => set({ kind: pick(['pattern', 'model'] as const, v) })}
                options={select(['pattern', 'model'] as const, (v) => w(`kind_${v}`))}
              />
            </Field>
            <Field label={w('stage')} error={at('stage')}>
              <Select
                value={draft.stage}
                onValueChange={(v) => set({ stage: pick(['input', 'output'] as const, v) })}
                options={select(['input', 'output'] as const, (v) => w(`stage_${v}`))}
              />
            </Field>
            <Field
              label={w('action')}
              help={
                action === 'mask'
                  ? w('maskNote')
                  : action === 'flag'
                    ? w(draft.kind === 'model' ? 'watchNoteModel' : 'watchNote')
                    : undefined
              }
              error={at('action')}
            >
              <Select
                value={action}
                onValueChange={(v) => set({ action: pick(actions, v) })}
                options={select(actions, (v) => w(`action_${v}`))}
              />
            </Field>
            {draft.kind === 'pattern' ? (
              <fieldset className="flex min-w-0 flex-col">
                <legend className="font-semibold">{w('detectors')}</legend>
                {detectors.map((one) => (
                  <Checkbox
                    key={one}
                    label={w(`detector_${one}`)}
                    checked={draft.detectors.includes(one)}
                    onCheckedChange={(on) =>
                      set({
                        detectors: detectors.filter((d) =>
                          d === one ? on === true : draft.detectors.includes(d),
                        ),
                      })
                    }
                  />
                ))}
                {need('needDetector') && (
                  <p role="alert" className="text-small text-danger">
                    {need('needDetector')}
                  </p>
                )}
                {draft.detectors.includes('words') && (
                  <Field label={w('words')} help={w('wordsHelp')} error={need('needWords')}>
                    <Textarea
                      value={draft.words}
                      onChange={(e) => set({ words: e.target.value })}
                    />
                  </Field>
                )}
                {draft.detectors.includes('regex') && (
                  <Field
                    label={w('patterns')}
                    help={w('patternsHelp')}
                    error={need('needPatterns')}
                  >
                    <Textarea
                      dir="ltr"
                      spellCheck={false}
                      value={draft.patterns}
                      onChange={(e) => set({ patterns: e.target.value })}
                    />
                  </Field>
                )}
                {draft.detectors.includes('max_chars') && (
                  <Field label={w('max')} error={need('needMax')}>
                    <NumberInput
                      key={editing.key}
                      value={draft.max}
                      min={1}
                      onValueChange={(max) => set({ max })}
                    />
                  </Field>
                )}
                {config && <p className="text-small text-danger">{config}</p>}
              </fieldset>
            ) : (
              <>
                <Field label={w('model')} help={w('modelHelp')} error={need('needModel')}>
                  <Select
                    value={draft.model}
                    onValueChange={(model) => set({ model })}
                    options={[
                      ...names.map((one) => one.name),
                      ...(draft.model && !names.some((one) => one.name === draft.model)
                        ? [draft.model]
                        : []),
                    ].map((value) => ({ value, label: value }))}
                  />
                </Field>
                <Field label={w('instruction')} error={need('needInstruction')}>
                  <Textarea
                    value={draft.instruction}
                    onChange={(e) => set({ instruction: e.target.value })}
                  />
                </Field>
                {draft.stage === 'input' ? (
                  <Field label={w('send')}>
                    <Select
                      value={draft.send}
                      onValueChange={(v) => set({ send: pick(sends, v) })}
                      options={select(sends, (v) => w(`send_${v}`))}
                    />
                  </Field>
                ) : (
                  <p className="text-body">{w('sendAnswer')}</p>
                )}
                {action === 'flag' && draft.on_error === 'refuse' && (
                  <Caution>{w('watchFails')}</Caution>
                )}
                <Field label={w('onError')} help={w('ceilingRefuses')} error={at('on_error')}>
                  <Select
                    value={draft.on_error}
                    onValueChange={(v) => set({ on_error: pick(['refuse', 'allow'] as const, v) })}
                    options={select(['refuse', 'allow'] as const, (v) => w(`onError_${v}`))}
                  />
                </Field>
                {config && <p className="text-small text-danger">{config}</p>}
              </>
            )}
            {draft.stage === 'output' && (
              <>
                <Field
                  label={w('stream')}
                  help={w(
                    action === 'flag' && draft.stream_mode === 'hold'
                      ? 'stream_holdWatch'
                      : `stream_${draft.stream_mode}Help`,
                  )}
                  error={at('stream_mode')}
                >
                  <Select
                    value={draft.stream_mode}
                    onValueChange={(v) => set({ stream_mode: pick(['hold', 'chunk'] as const, v) })}
                    options={select(['hold', 'chunk'] as const, (v) => w(`stream_${v}`))}
                  />
                </Field>
                {draft.stream_mode === 'chunk' && action !== 'flag' && (
                  <ul aria-label={w('warnings')} className="flex flex-col gap-1 text-body">
                    {chunkWarnings(draft).map((key) => (
                      <li key={key}>
                        <Caution>{w(key)}</Caution>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className="font-semibold">{w('names')}</legend>
              <MultiSelect
                key={editing.key}
                aria-label={w('names')}
                value={draft.names}
                onValueChange={(chosen) => set({ names: chosen })}
                options={names.map((one) => ({ value: one.id, label: one.name }))}
                labels={{
                  placeholder: w('allNames'),
                  options: t('common.controls.options'),
                  remove: t('common.controls.remove'),
                  none: w('allNames'),
                }}
              />
              <p className="text-small text-text-muted">{w('namesHelp')}</p>
              {at('names') && <p className="text-small text-danger">{at('names')}</p>}
            </fieldset>
            <Switch
              label={t('page.catalogue.enabled')}
              checked={draft.enabled}
              onCheckedChange={(enabled) => set({ enabled })}
            />
            <Refusal error={error} />
          </form>
        </Card>
      </EffectPanel>
      <IdleBar show={!editing.dirty} isNew={!opened} />
      <Changes
        draft={editing}
        isNew={!opened}
        objectId={opened?.id}
        refresh={refresh}
        onError={setError}
        describe={(one) => [
          { id: 'title', label: w('title'), text: one.title },
          {
            id: 'state',
            label: t('page.catalogue.state'),
            text: t(one.enabled ? 'common.on' : 'common.off'),
          },
          { id: 'kind', label: w('kind'), text: w(`kind_${one.kind}`) },
          { id: 'stage', label: w('stage'), text: w(`stage_${one.stage}`) },
          { id: 'action', label: w('action'), text: w(`action_${acts(one)}`) },
          { id: 'looks', label: w('detectors'), text: looks(one) },
          { id: 'names', label: w('names'), text: where(one) },
          ...(one.stage === 'output'
            ? [{ id: 'stream', label: w('stream'), text: w(`stream_${one.stream_mode}`) }]
            : []),
          ...(one.kind === 'model' && one.stage === 'input'
            ? [{ id: 'send', label: w('send'), text: w(`send_${one.send}`) }]
            : []),
        ]}
        action={(before, after) => {
          if (!opened) return w(after.enabled ? `start${acts(after)}` : 'addAction');
          if (acts(before) !== acts(after) && after.enabled) return w(`start${acts(after)}`);
          const onlyState =
            before.enabled !== after.enabled &&
            JSON.stringify({ ...before, enabled: after.enabled }) === JSON.stringify(after);
          if (onlyState) return w(after.enabled ? 'onAction' : 'offAction');
          return w('saveAction');
        }}
        ready={() => {
          const wanting = missing(draft);
          setOpen(wanting);
          return wanting.length === 0;
        }}
        write={async (one, version) => {
          if (!opened) return { id: await create('guards', body(one)) };
          return await change('guards', opened.id, { ...body(one), version });
        }}
        onSaved={(answer) => {
          if (!opened) void navigate(answer.id ? `/guards/${answer.id}` : '/guards');
          else void navigate(`/guards/${opened.id}`);
        }}
      />
    </div>
  );
}
