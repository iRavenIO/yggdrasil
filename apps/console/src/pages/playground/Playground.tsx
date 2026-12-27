// The playground: the messages, and up to three columns that answer
// them side by side, each with its own model, settings and stop. Nothing of it is kept in the
// address but the prompt version that is to be loaded.
import { Button, Card, Field, NumberInput, PageHeader, Select, Textarea } from '@iraven/odin-ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useModels, useNames, usePrices, useProviders, useRoutes } from '../../api/hooks/huginn';
import { Empty, LoadFailed, PageSkeleton } from '../../shell/states';
import { choose } from '../models/choose';
import { limitOf } from '../start/cost';
import { useCallable } from '../start/queries';
import { Answer } from './Answer';
import { useRuns } from './calls';
import { Prompts, usePromptLoad } from './Prompts';
import type { Column, Run } from './calls';
import { handedOver, roles, taken, filled, valueOf } from './draft';
import type { Message } from './draft';

const MOST = 3;
/** The option of a list that leaves the choice to the gateway. */
const ANY = '-';

const columnOf = (id: number, name: string): Column => ({
  id,
  name,
  model: '',
  provider: '',
  temperature: null,
  maxTokens: null,
});

export default function Playground({ title }: { title: string }) {
  const { t } = useTranslation();
  const names = useCallable();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} description={t('page.playground.description')} />
      {names.data === undefined ? (
        names.error ? (
          <LoadFailed onRetry={() => void names.refetch()} />
        ) : (
          <PageSkeleton />
        )
      ) : names.data.length === 0 ? (
        <Empty title={t('page.playground.noNames')} text={t('page.playground.noNamesText')} />
      ) : (
        <Play names={names.data} />
      )}
    </div>
  );
}

function Play({ names }: { names: string[] }) {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  // What the page of a trace handed over. It is read once.
  const [from] = useState(handedOver);
  useEffect(taken, []);
  const first = from?.name && names.includes(from.name) ? from.name : (names[0] ?? '');
  const [messages, setMessages] = useState<Message[]>(() =>
    from?.messages.length ? from.messages : [{ role: 'user', content: '' }],
  );
  const [columns, setColumns] = useState([columnOf(1, first)]);
  const prompt = usePromptLoad(messages, setMessages, {
    name: search.get('prompt') ?? '',
    version: Number(search.get('version')) || 0,
  });
  const { runs, send, stop, forget } = useRuns();
  const [values, setValues] = useState<Record<string, string>>({});
  /** A send was held back for an empty variable. */
  const [held, setHeld] = useState(false);
  const variables = prompt.variables.filter((name) =>
    messages.some((one) => one.content.includes(`{{${name}}}`)),
  );
  const unfilled = variables.filter((name) => !valueOf(values, name).trim());
  const models = useModels();
  const providers = useProviders();

  const running = columns.some((one) => runs[one.id]?.state === 'running');
  const empty = messages.every((one) => one.content.trim() === '');
  const change = (at: number, more: Partial<Message>) =>
    setMessages((all) => all.map((one, i) => (i === at ? { ...one, ...more } : one)));
  const routes = useRoutes();
  const prices = usePrices();
  const called = useNames();
  const known = [models, providers, routes, prices, called];
  // Which limit a provider takes is read from the routes; a limit waits until they are there.
  const waiting = columns.some((one) => one.maxTokens !== null) && known.some((q) => q.isPending);
  const limitFor = (column: Column) => {
    const all = models.data ?? [];
    const picked = all.find((one) => one.slug === column.model);
    const slug = all.find((one) => one.slug === column.name);
    const named = called.data?.find((one) => one.name === column.name);
    // A slug may stand for a name, as in pages/start/cost.ts.
    const base = named ?? (slug ? called.data?.[0] : undefined);
    if (!base) return 'max_tokens';
    const only = picked ?? (named ? undefined : slug);
    const served = only
      ? { ...base, id: only.id, models: [{ model: only.id, priority: 0, weight: 1 }] }
      : base;
    const provider = providers.data?.find((one) => one.name === column.provider);
    const catalogue = {
      models: all,
      routes: (routes.data ?? []).filter((one) => !provider || one.provider_id === provider.id),
      providers: providers.data ?? [],
      prices: prices.data ?? [],
      health: [],
    };
    const call = { door: 'openai_chat', stream: true, input: 1, output: column.maxTokens ?? 1 };
    const { order } = choose(served, catalogue, call, Date.now());
    return limitOf(order, providers.data ?? []);
  };
  const sendAll = () => {
    setHeld(unfilled.length > 0);
    if (unfilled.length > 0) return;
    const sent = filled(messages, variables, values);
    for (const column of columns) {
      send(column, { messages: sent, prompt: prompt.mark, limit: limitFor(column) });
    }
  };

  return (
    <>
      {from?.left && from.left.length > 0 && (
        <p role="note" className="text-body text-warning wrap-anywhere">
          {t('page.playground.leftOut', {
            what: from.left.map((one) => t(`page.playground.left.${one}`)).join(', '),
          })}
        </p>
      )}
      <Card title={t('page.playground.messages')}>
        <form
          data-stays
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!running && !empty && !waiting) sendAll();
          }}
        >
          <Prompts load={prompt} />
          {messages.map((message, at) => (
            <fieldset key={at} className="flex min-w-0 flex-col gap-2">
              <legend className="sr-only">
                {t('page.playground.message', { number: at + 1 })}
              </legend>
              <div className="flex flex-wrap items-end gap-2">
                <Field label={t('page.playground.who', { number: at + 1 })}>
                  <Select
                    value={message.role}
                    onValueChange={(value) =>
                      change(at, { role: roles.find((role) => role === value) ?? 'user' })
                    }
                    options={roles.map((role) => ({
                      value: role,
                      label: t(`page.playground.role.${role}`),
                    }))}
                  />
                </Field>
                {messages.length > 1 && (
                  <Button onClick={() => setMessages(messages.filter((_, i) => i !== at))}>
                    {t('page.playground.removeMessage', { number: at + 1 })}
                  </Button>
                )}
              </div>
              <Field label={t('page.playground.text', { number: at + 1 })} wide>
                <Textarea
                  value={message.content}
                  onChange={(event) => change(at, { content: event.target.value })}
                />
              </Field>
            </fieldset>
          ))}
          {variables.length > 0 && (
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="text-body font-semibold">{t('page.playground.variables')}</legend>
              {variables.map((name) => (
                <Field
                  key={name}
                  label={t('page.playground.variable', { name })}
                  error={
                    held && !valueOf(values, name).trim() ? t('page.playground.noValue') : undefined
                  }
                  wide
                >
                  <Textarea
                    value={valueOf(values, name)}
                    onChange={(event) => setValues({ ...values, [name]: event.target.value })}
                  />
                </Field>
              ))}
            </fieldset>
          )}
          {held && unfilled.length > 0 && (
            <p role="alert" className="text-body text-danger wrap-anywhere">
              {t('page.playground.unfilled', { names: unfilled.join(', ') })}
            </p>
          )}
          <p className="text-small text-text-muted">{t('page.playground.costs')}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={running || empty || waiting}>
              {t('page.playground.send')}
            </Button>
            <Button onClick={() => setMessages([...messages, { role: 'user', content: '' }])}>
              {t('page.playground.addMessage')}
            </Button>
            {columns.length < MOST && (
              <Button
                onClick={() =>
                  setColumns((all) => [
                    ...all,
                    columnOf(Math.max(...all.map((one) => one.id)) + 1, first),
                  ])
                }
              >
                {t('page.playground.addColumn')}
              </Button>
            )}
          </div>
        </form>
      </Card>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {columns.map((column, at) => (
          <Settings
            key={column.id}
            number={at + 1}
            column={column}
            names={names}
            models={(models.data ?? []).filter((one) => one.enabled).map((one) => one.slug)}
            providers={(providers.data ?? []).map((one) => one.name)}
            run={runs[column.id]}
            onChange={(more) =>
              setColumns((all) =>
                all.map((one) => (one.id === column.id ? { ...one, ...more } : one)),
              )
            }
            onStop={() => stop(column.id)}
            onRemove={
              columns.length > 1
                ? () => {
                    forget(column.id);
                    setColumns((all) => all.filter((one) => one.id !== column.id));
                  }
                : undefined
            }
          />
        ))}
      </div>
    </>
  );
}

interface SettingsProps {
  number: number;
  column: Column;
  names: string[];
  models: string[];
  providers: string[];
  run: Run | undefined;
  onChange: (more: Partial<Column>) => void;
  onStop: () => void;
  onRemove: (() => void) | undefined;
}

function Settings({ number, column, run, onChange, onStop, onRemove, ...lists }: SettingsProps) {
  const { t } = useTranslation();
  const same = (all: string[]) => all.map((one) => ({ value: one, label: one }));
  const orAny = (all: string[]) => [
    { value: ANY, label: t('page.playground.gateway') },
    ...same(all),
  ];
  const chosen = (value: string) => (value === ANY ? '' : value);
  return (
    <section
      aria-label={t('page.playground.column', { number })}
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-4"
    >
      <h2 className="text-lead font-semibold">{t('page.playground.column', { number })}</h2>
      <Field label={t('page.playground.name')} wide>
        <Select
          value={column.name}
          onValueChange={(name) => onChange({ name })}
          options={same(lists.names)}
        />
      </Field>
      <Field label={t('page.playground.model')} wide>
        <Select
          value={column.model || ANY}
          onValueChange={(value) => onChange({ model: chosen(value) })}
          options={orAny(lists.models)}
        />
      </Field>
      <Field label={t('page.playground.provider')} wide>
        <Select
          value={column.provider || ANY}
          onValueChange={(value) => onChange({ provider: chosen(value) })}
          options={orAny(lists.providers)}
        />
      </Field>
      <Field
        label={t('page.playground.temperature')}
        help={t('page.playground.temperatureHelp')}
        wide
      >
        <NumberInput
          min={0}
          step={0.1}
          value={column.temperature}
          onValueChange={(temperature) => onChange({ temperature })}
        />
      </Field>
      <Field label={t('page.playground.maxTokens')} help={t('page.playground.maxTokensHelp')} wide>
        <NumberInput
          min={1}
          value={column.maxTokens}
          onValueChange={(maxTokens) => onChange({ maxTokens })}
        />
      </Field>
      {onRemove && (
        <div>
          <Button onClick={onRemove}>{t('page.playground.removeColumn', { number })}</Button>
        </div>
      )}
      {run && <Answer run={run} onStop={onStop} />}
    </section>
  );
}
