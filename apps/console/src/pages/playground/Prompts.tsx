// A prompt version to load. It is read when the member chooses it, or follows a link to it, and the
// page stays at that version: nothing replaces the messages by itself.
import { Button, Dialog, Field, Select } from '@iraven/odin-ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePrompt, usePrompts } from '../../api/hooks/quality';
import type { PromptBody, PromptVersion } from '../../api/hooks/quality';
import { LoadFailed } from '../../shell/states';
import { roles } from './draft';
import type { Message } from './draft';
import { variablesOf } from '../quality/promptText';

const messagesFrom = (body: PromptBody): Message[] =>
  typeof body === 'string'
    ? [{ role: 'user', content: body }]
    : body.map((one) => ({
        role: roles.find((role) => role === one.role) ?? 'user',
        content: one.content,
      }));

/** What would be sent: two lists that send the same are the same. */
const sentOf = (messages: Message[]) =>
  JSON.stringify(
    messages.filter((one) => one.content.trim() !== '').map((one) => [one.role, one.content]),
  );

interface Wanted {
  name: string;
  /** 0 for the newest at the moment it is read. */
  version: number;
  /** The messages when it was asked for: what was typed since is not replaced. */
  before: Message[];
}

export function usePromptLoad(
  messages: Message[],
  setMessages: (messages: Message[]) => void,
  from: { name: string; version: number },
) {
  const [wanted, setWanted] = useState<Wanted | undefined>(() =>
    from.name ? { ...from, before: messages } : undefined,
  );
  const [loaded, setLoaded] = useState<{ name: string; version: number; messages: Message[] }>();
  const name = wanted?.name ?? loaded?.name ?? '';
  const same = loaded !== undefined && sentOf(messages) === sentOf(loaded.messages);
  /** Whether loading would lose something that was typed. */
  const changed = loaded ? !same : sentOf(messages) !== sentOf([]);
  return {
    name,
    wanted,
    loaded,
    changed,
    /** `name@version` while the messages are those of the version, else empty. */
    mark: same ? `${loaded.name}@${loaded.version}` : '',
    /** The `{{names}}` of the loaded version. */
    variables: loaded ? variablesOf(loaded.messages) : [],
    choose: (name: string, version = 0) => setWanted({ name, version, before: messages }),
    load: (name: string, version: PromptVersion) => {
      const next = messagesFrom(version.body);
      setMessages(next);
      setLoaded({ name, version: version.version, messages: next });
      setWanted(undefined);
    },
    /** What was asked for is not there, or waits for a press: asked no more. */
    untouched: wanted !== undefined && wanted.before === messages,
  };
}

type Load = ReturnType<typeof usePromptLoad>;

export function Prompts({ load }: { load: Load }) {
  const { t } = useTranslation();
  const prompts = usePrompts();
  const names = (prompts.data ?? []).filter((one) => one.versions > 0).map((one) => one.name);
  if (names.length === 0 && !load.name) return null;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t('page.playground.prompt')}>
          <Select
            value={load.name}
            onValueChange={(name) => load.choose(name)}
            options={names.map((name) => ({ value: name, label: name }))}
            labels={{ placeholder: t('page.playground.noPrompt') }}
          />
        </Field>
        {load.name && <Versions key={load.name} load={load} />}
      </div>
    </div>
  );
}

function Versions({ load }: { load: Load }) {
  const { t } = useTranslation();
  const page = usePrompt(load.name);
  const [asked, setAsked] = useState<PromptVersion>();
  const all = [...(page.data?.versions ?? [])].sort((a, b) => b.version - a.version);
  const newest = all[0];
  const { wanted, loaded } = load;
  const found = wanted && all.find((one) => one.version === (wanted.version || newest?.version));
  // Once, when the read that was asked for has come, and only over what was there then.
  const ready = found && !page.isFetching && load.untouched ? found : undefined;
  const { name, load: take } = load;
  useEffect(() => {
    if (ready) take(name, ready);
  }, [ready, name, take]);

  if (page.error && !page.data) return <LoadFailed onRetry={() => void page.refetch()} />;
  if (!newest) return null;
  const missing = wanted && !page.isFetching && !found ? wanted.version : 0;
  // The version a press would load: a newer one, or the one that waits.
  const offered =
    wanted && !page.isFetching && !load.untouched
      ? (found ?? newest)
      : missing || (loaded && newest.version > loaded.version)
        ? newest
        : undefined;
  return (
    <>
      <Field label={t('page.playground.version')}>
        <Select
          value={loaded && loaded.name === load.name ? String(loaded.version) : ''}
          onValueChange={(value) => load.choose(load.name, Number(value))}
          options={all.map((one) => ({ value: String(one.version), label: String(one.version) }))}
          labels={{ placeholder: t('common.choose') }}
        />
      </Field>
      <div role="status" className="flex basis-full flex-col items-start gap-2 text-small">
        {Boolean(missing) && <p>{t('page.playground.noVersion', { version: missing })}</p>}
        {offered && loaded && offered.version > loaded.version && (
          <p className="text-text-muted">
            {t('page.playground.newer', { version: offered.version })}
          </p>
        )}
        {offered && (
          <Button
            onClick={() => (load.changed ? setAsked(offered) : load.load(load.name, offered))}
          >
            {t('page.playground.loadVersion', { version: offered.version })}
          </Button>
        )}
        {loaded && loaded.name === load.name && (
          <p className="text-text-muted">
            {t(load.mark ? 'page.playground.marked' : 'page.playground.unmarked', {
              prompt: `${loaded.name}@${loaded.version}`,
            })}
          </p>
        )}
      </div>
      {asked && (
        <Dialog
          open
          onOpenChange={(open) => !open && setAsked(undefined)}
          title={t('page.playground.replaceTitle')}
          description={t('page.playground.replaceText', { version: asked.version })}
          labels={{ close: t('common.cancel') }}
          footer={
            <>
              <Button onClick={() => setAsked(undefined)}>{t('page.playground.keep')}</Button>
              <Button
                variant="primary"
                onClick={() => {
                  load.load(load.name, asked);
                  setAsked(undefined);
                }}
              >
                {t('page.playground.replace')}
              </Button>
            </>
          }
        />
      )}
    </>
  );
}
