// One prompt: its versions, the text and the variables of the chosen one, its labels, and what
// differs between two of them. A version is never changed: a new one is made from it.
import {
  Button,
  Card,
  CodeEditor,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
  Link,
} from '@iraven/odin-ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import {
  makeVersion,
  removeLabel,
  setLabel,
  usePrompt,
  useVersions,
} from '../../api/hooks/quality';
import type {
  Message,
  Prompt as OnePrompt,
  PromptBody,
  PromptPage,
  PromptVersion,
} from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Empty, Missing, PageState } from '../../shell/states';
import { useNameOf } from '../../shell/useNameOf';
import { Facts, When } from '../access/common';
import { FormDialog } from '../models/common';
import { Averages, Delete, Refusal, useFieldWords, useSave } from './common';
import { LabelBadge } from './LabelBadge';
import { difference, isJson, labelName, objectOf, textOf, variablesOf } from './promptText';

const well =
  'min-w-0 rounded-row bg-well p-3 font-mono text-code whitespace-pre-wrap wrap-anywhere';

export default function Prompt({ name }: { name: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const page = usePrompt(name);
  const [making, setMaking] = useState(false);
  if (page.error instanceof ApiError && page.error.status === 404) {
    return (
      <Missing
        back="/prompts"
        title={t('page.quality.prompts.missing')}
        text={t('page.quality.missingText')}
      />
    );
  }
  const may = me.can('saga.evals.write');
  const add = may ? (
    <Button variant="primary" onClick={() => setMaking(true)}>
      {t('page.quality.prompts.addVersion')}
    </Button>
  ) : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!page.data && <PageHeader title={t('nav.prompts')} />}
      <PageState
        query={page}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.quality.prompts.oneNotRead')}
      >
        {(all) => (
          <>
            <ObjectHeader
              list={{ to: '/prompts', label: t('nav.prompts') }}
              name={all.prompt.name}
              line={t(`page.quality.prompts.line.${all.prompt.kind}`)}
              actions={all.versions.length > 0 ? add : undefined}
            />
            {all.versions.length === 0 ? (
              <Empty
                title={t('page.quality.prompts.noVersion')}
                text={t('page.quality.prompts.noVersionText')}
                action={add}
              />
            ) : (
              <Versions page={all} may={may} />
            )}
            {making && (
              <MakeVersion
                prompt={all.prompt}
                from={all.versions[0]}
                onClose={() => setMaking(false)}
              />
            )}
          </>
        )}
      </PageState>
    </div>
  );
}

function Versions({ page, may }: { page: PromptPage; may: boolean }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { versions, prompt, truncated } = page;
  const find = (key: string) => versions.find((one) => String(one.version) === params.get(key));
  const chosen = find('version') ?? versions[0];
  const me = useMember();
  const playground = me.isOn('huginn') && me.can('huginn.route.override');
  const other = find('with');
  const { said } = useNameOf(versions.map((one) => one.made_by));
  const set = (key: string, value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  if (!chosen) return null;
  const labelsOf = (version: number) =>
    Object.entries(prompt.labels)
      .filter(([, at]) => at === version)
      .map(([label]) => label);
  const rest = versions.filter((one) => one !== chosen);
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[var(--width-cell)_minmax(0,1fr)]">
      <nav
        aria-label={t('page.quality.prompts.versions')}
        className="max-h-(--width-field) min-w-0 overflow-y-auto rounded-card border border-border bg-card p-2 lg:max-h-none"
      >
        <ul className="flex min-w-0 flex-col gap-1">
          {versions.map((one) => (
            <li key={one.version}>
              <button
                type="button"
                aria-current={one === chosen || undefined}
                onClick={() => set('version', String(one.version))}
                className={`flex w-full min-w-0 cursor-pointer flex-col gap-1 rounded-row p-2 text-start text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${one === chosen ? 'bg-chosen' : 'hover:bg-quiet-hover'}`}
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className={one === chosen ? 'font-semibold' : 'font-medium'}>
                    {t('page.quality.prompts.version', { version: one.version })}
                  </span>
                  {labelsOf(one.version).map((label) => (
                    <LabelBadge key={label}>{label}</LabelBadge>
                  ))}
                </span>
                <span className="text-small text-text-muted">
                  <When at={one.made_at} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        {truncated && (
          <p className="p-2 text-small text-text-muted">{t('page.quality.prompts.older')}</p>
        )}
      </nav>
      <div className="flex min-w-0 flex-col gap-4">
        <Card
          title={t('page.quality.prompts.version', { version: chosen.version })}
          level={2}
          {...(chosen.note && { description: chosen.note })}
          {...(playground && {
            actions: (
              <Link asChild>
                <RouterLink
                  to={`/playground?prompt=${encodeURIComponent(prompt.name)}&version=${chosen.version}`}
                >
                  {t('page.quality.prompts.playground')}
                </RouterLink>
              </Link>
            ),
          })}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <Body body={chosen.body} />
            <Facts
              of={[
                [t('page.quality.prompts.variables'), <Variables key="v" of={chosen.variables} />],
                [t('page.quality.prompts.madeBy'), said(chosen.made_by)],
                [t('page.quality.prompts.made'), <When key="at" at={chosen.made_at} />],
              ]}
            />
            {Object.keys(chosen.config).length > 0 && (
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="text-small text-text-muted">{t('page.quality.prompts.config')}</h3>
                <pre className={well}>{JSON.stringify(chosen.config, null, 2)}</pre>
              </div>
            )}
          </div>
        </Card>
        <Labels prompt={prompt} version={chosen.version} may={may} />
        {rest.length > 0 && (
          <Card
            title={t('page.quality.prompts.compare')}
            level={2}
            description={t('page.quality.prompts.compareText')}
          >
            <div className="flex min-w-0 flex-col gap-4">
              <div className="max-w-(--width-field)">
                <Field label={t('page.quality.prompts.compareWith')}>
                  <Select
                    value={other && other !== chosen ? String(other.version) : ''}
                    onValueChange={(next) => set('with', next)}
                    labels={{ placeholder: t('page.quality.prompts.chooseVersion') }}
                    options={rest.map((one) => ({
                      value: String(one.version),
                      label: t('page.quality.prompts.version', { version: one.version }),
                    }))}
                  />
                </Field>
              </div>
              {other && other !== chosen && <Compare name={prompt.name} a={other} b={chosen} />}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function Body({ body }: { body: PromptBody }) {
  const { t } = useTranslation();
  if (typeof body === 'string') return <pre className={well}>{body}</pre>;
  return (
    <ol className="flex min-w-0 flex-col gap-3">
      {body.map((one, index) => (
        <li key={index} className="flex min-w-0 flex-col gap-1">
          <span className="text-small text-text-muted">{t(`page.quality.role.${one.role}`)}</span>
          <pre className={well}>{one.content}</pre>
        </li>
      ))}
    </ol>
  );
}

function Variables({ of }: { of: string[] }) {
  const { t } = useTranslation();
  if (of.length === 0) return <>{t('common.none')}</>;
  return (
    <span className="flex min-w-0 flex-wrap gap-2">
      {of.map((one) => (
        <LabelBadge key={one}>{one}</LabelBadge>
      ))}
    </span>
  );
}

/** The labels of the prompt. A program asks by label, so moving one changes what it gets. */
function Labels({ prompt, version, may }: { prompt: OnePrompt; version: number; may: boolean }) {
  const { t } = useTranslation();
  const save = useSave();
  const [open, setOpen] = useState(false);
  const all = Object.entries(prompt.labels);
  return (
    <Card
      title={t('page.quality.prompts.labels')}
      level={2}
      description={t('page.quality.prompts.labelsText')}
      actions={
        may && (
          <Button onClick={() => setOpen(true)}>
            {t('page.quality.prompts.setLabel', { version })}
          </Button>
        )
      }
    >
      <ul className="flex min-w-0 flex-col divide-y divide-border">
        {all.map(([label, at]) => (
          <li
            key={label}
            className="flex min-h-control min-w-0 flex-wrap items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-3 text-body">
              <LabelBadge>{label}</LabelBadge>
              {t('page.quality.prompts.version', { version: at })}
            </span>
            {may && label !== 'latest' && (
              <span className="flex flex-wrap gap-2">
                {at !== version && (
                  <Button
                    disabled={save.busy}
                    aria-label={t('page.quality.prompts.moveOf', { label, version })}
                    onClick={() => void save.run(() => setLabel(prompt.name, label, version))}
                  >
                    {t('page.quality.prompts.move', { version })}
                  </Button>
                )}
                <Delete
                  name={label}
                  word={t('common.remove')}
                  text={t('page.quality.prompts.removeLabel')}
                  onDelete={() => removeLabel(prompt.name, label)}
                />
              </span>
            )}
          </li>
        ))}
      </ul>
      <Refusal error={save.error} />
      {open && <LabelForm prompt={prompt} version={version} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function LabelForm({
  prompt,
  version,
  onClose,
}: {
  prompt: OnePrompt;
  version: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const [label, setTyped] = useState('');
  const now = Object.entries(prompt.labels).find(([one]) => one === label)?.[1];
  const wrong = label !== '' && !labelName(label);
  return (
    <FormDialog
      title={t('page.quality.prompts.setLabel', { version })}
      action={t('page.quality.prompts.set')}
      onClose={onClose}
      onSubmit={() => save.run(() => setLabel(prompt.name, label, version))}
      blocked={!labelName(label)}
    >
      <Field
        label={t('page.quality.prompts.label')}
        help={
          now !== undefined && now !== version
            ? t('page.quality.prompts.moves', { from: now, to: version })
            : t('page.quality.prompts.labelHelp')
        }
        error={wrong ? t('page.quality.prompts.labelWrong') : at('label')}
      >
        <Input
          value={label}
          maxLength={32}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => setTyped(e.target.value)}
        />
      </Field>
      <Refusal error={save.error} />
    </FormDialog>
  );
}

const grounds = {
  a: 'bg-danger-subtle text-danger',
  b: 'bg-success-subtle text-success',
  both: '',
};
const signs = { a: '-', b: '+', both: ' ' };

function Compare({ name, a, b }: { name: string; a: PromptVersion; b: PromptVersion }) {
  const { t } = useTranslation();
  const both = useVersions(name, a.version, b.version);
  const lines = difference(textOf(a.body), textOf(b.body));
  const says = {
    a: t('page.quality.prompts.onlyIn', { version: a.version }),
    b: t('page.quality.prompts.onlyIn', { version: b.version }),
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {lines.every((one) => one.of === 'both') ? (
        <p role="status" className="text-text-muted">
          {t('page.quality.prompts.same')}
        </p>
      ) : (
        <ol
          aria-label={t('page.quality.prompts.differs', { a: a.version, b: b.version })}
          className={well}
        >
          {lines.map((one, index) => (
            <li key={index} className={`flex min-w-0 gap-2 px-1 ${grounds[one.of]}`}>
              <span aria-hidden className="w-3 shrink-0">
                {signs[one.of]}
              </span>
              {one.of !== 'both' && <span className="sr-only">{says[one.of]}</span>}
              <span className="min-w-0">{one.text || ' '}</span>
            </li>
          ))}
        </ol>
      )}
      <PageState
        query={both}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.quality.prompts.scoresNotRead')}
      >
        {(sides) => (
          <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2">
            {[sides.a, sides.b].map((side) => (
              <div key={side.version.version} className="flex min-w-0 flex-col gap-2">
                <h3 className="font-semibold">
                  {t('page.quality.prompts.scoresOf', { version: side.version.version })}
                </h3>
                <Averages of={side.scores} />
              </div>
            ))}
          </div>
        )}
      </PageState>
    </div>
  );
}

const roles = ['system', 'user', 'assistant'] as const;
type Row = Message & { key: number };

function MakeVersion({
  prompt,
  from,
  onClose,
}: {
  prompt: OnePrompt;
  from: PromptVersion | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const before = from?.body;
  const [text, setText] = useState(typeof before === 'string' ? before : '');
  const [rows, setRows] = useState<Row[]>(() =>
    (Array.isArray(before) ? before : [{ role: 'system' as const, content: '' }]).map(
      (one, key) => ({ ...one, key }),
    ),
  );
  const [config, setConfig] = useState(JSON.stringify(from?.config ?? {}, null, 2));
  const [note, setNote] = useState('');
  const chat = prompt.kind === 'chat';
  const body: PromptBody = chat ? rows.map(({ role, content }) => ({ role, content })) : text;
  const settings = objectOf(config);
  const blocked = !settings || (chat ? rows.some((one) => !one.content.trim()) : !text.trim());
  const put = (key: number, next: Partial<Message>) =>
    setRows((all) => all.map((one) => (one.key === key ? { ...one, ...next } : one)));
  const editor = {
    language: 'text' as const,
    labels: { leave: t('page.quality.prompts.leaveEditor') },
  };
  return (
    <FormDialog
      title={t('page.quality.prompts.addVersion')}
      action={t('page.quality.prompts.saveVersion')}
      onClose={onClose}
      onSubmit={() =>
        save.run(() =>
          makeVersion(prompt.name, {
            body,
            config: settings,
            ...(note.trim() && { note: note.trim() }),
          }),
        )
      }
      blocked={blocked}
      side
    >
      <p className="text-text-muted">{t('page.quality.prompts.saveText')}</p>
      {chat ? (
        <>
          {rows.map((one, index) => (
            <fieldset key={one.key} className="flex min-w-0 flex-col gap-2">
              <legend className="sr-only">
                {t('page.quality.prompts.message', { number: index + 1 })}
              </legend>
              <div className="flex min-w-0 items-end gap-2">
                <div className="min-w-0 grow">
                  <Field label={t('page.quality.prompts.messageBy', { number: index + 1 })}>
                    <Select
                      value={one.role}
                      onValueChange={(next) =>
                        put(one.key, { role: roles.find((role) => role === next) ?? one.role })
                      }
                      options={roles.map((value) => ({
                        value,
                        label: t(`page.quality.role.${value}`),
                      }))}
                    />
                  </Field>
                </div>
                {rows.length > 1 && (
                  <Button
                    variant="quiet"
                    aria-label={t('page.quality.prompts.removeMessage', { number: index + 1 })}
                    onClick={() => setRows((all) => all.filter((row) => row.key !== one.key))}
                  >
                    {t('common.remove')}
                  </Button>
                )}
              </div>
              <CodeEditor
                {...editor}
                label={t('page.quality.prompts.message', { number: index + 1 })}
                defaultValue={one.content}
                onValueChange={(content) => put(one.key, { content })}
              />
            </fieldset>
          ))}
          {rows.length < 100 && (
            <div>
              <Button
                onClick={() =>
                  setRows((all) => [
                    ...all,
                    {
                      role: 'user',
                      content: '',
                      key: Math.max(-1, ...all.map((one) => one.key)) + 1,
                    },
                  ])
                }
                icon={<Plus aria-hidden className="size-4" />}
              >
                {t('page.quality.prompts.addMessage')}
              </Button>
            </div>
          )}
        </>
      ) : (
        <CodeEditor
          {...editor}
          label={t('page.quality.prompts.body')}
          defaultValue={text}
          onValueChange={setText}
        />
      )}
      <div role="status" className="flex min-w-0 flex-col gap-1">
        <span className="text-small text-text-muted">{t('page.quality.prompts.variables')}</span>
        <Variables of={variablesOf(body)} />
        <span className="text-small text-text-muted">{t('page.quality.prompts.variableHelp')}</span>
      </div>
      <CodeEditor
        language="json"
        label={t('page.quality.prompts.config')}
        defaultValue={config}
        onValueChange={setConfig}
        labels={{
          leave: t('page.quality.prompts.leaveEditor'),
          invalidJson: (line) => t('page.quality.invalidJson', { line }),
        }}
        {...(!settings && isJson(config) && { error: t('page.quality.notObject') })}
      />
      <Field label={t('page.quality.prompts.note')} error={at('note')}>
        <Textarea
          rows={2}
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <Refusal error={save.error} />
    </FormDialog>
  );
}
