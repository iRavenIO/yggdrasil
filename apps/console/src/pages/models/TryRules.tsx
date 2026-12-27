import {
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  KeyValueInput,
  NumberInput,
  Select,
  State,
} from '@iraven/odin-ui';
import type { KeyValue } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { tryRules } from '../../api/hooks/huginn';
import type { RuleCall } from '../../api/hooks/huginn';
import { Refusal } from './common';
import { useGroupNames } from './useGroupNames';

export type Tried = Awaited<ReturnType<typeof tryRules>>;

const doors = [
  'openai_chat',
  'openai_responses',
  'anthropic_messages',
  'embeddings',
  'native',
] as const;
const callers = ['user', 'user_key', 'key'] as const;
const roles = ['owner', 'admin', 'developer', 'reader'];

const record = (pairs: KeyValue[]) =>
  Object.fromEntries(pairs.map((pair) => [pair.key, pair.value]));

/** A described call, sent to see which rule takes it. Nothing is written. */
export function TryRules({
  names,
  onTried,
}: {
  names: string[];
  onTried: (tried: Tried | undefined) => void;
}) {
  const { t } = useTranslation();
  const groups = useGroupNames();
  const [name, setName] = useState('');
  const [door, setDoor] = useState<(typeof doors)[number]>('openai_chat');
  const [flags, setFlags] = useState({ stream: false, has_tools: false, has_images: false });
  const [tokens, setTokens] = useState<number | null>(100);
  const [caller, setCaller] = useState<(typeof callers)[number]>('user');
  const [role, setRole] = useState('-');
  const [member, setMember] = useState<string[]>([]);
  const [attrs, setAttrs] = useState<KeyValue[]>([]);
  const [key, setKey] = useState('');
  const [tags, setTags] = useState<KeyValue[]>([]);
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<Tried>();
  const [opened, setOpened] = useState(false);
  const send = async () => {
    const body: RuleCall = {
      name: name.trim(),
      door,
      ...flags,
      input_tokens: tokens ?? 0,
      caller,
      user: {
        ...(role !== '-' && { role }),
        groups: member,
        attrs: record(attrs),
      },
      ...(caller !== 'user' && key && { key }),
      tags: record(tags),
    };
    setWorking(true);
    setError(undefined);
    setDone(undefined);
    onTried(undefined);
    try {
      const answer = await tryRules(body);
      setDone(answer);
      onTried(answer);
    } catch (failed) {
      setError(failed);
    } finally {
      setWorking(false);
    }
  };

  const pairs = {
    key: t('page.rules.pairName'),
    value: t('page.rules.pairValue'),
    add: t('page.rules.pairAdd'),
    remove: t('common.controls.remove'),
    duplicate: t('common.controls.duplicate'),
    empty: t('common.none'),
  };

  return (
    <Card title={t('page.rules.try')} description={t('page.rules.tryText')}>
      {/* On a phone the form is longer than the list above it, so it opens when it is asked for. */}
      {!opened && (
        <div className="md:hidden">
          <Button onClick={() => setOpened(true)}>{t('page.rules.tryOpen')}</Button>
        </div>
      )}
      <form
        data-stays
        className={`flex min-w-0 flex-col gap-4 ${opened ? '' : 'max-md:hidden'}`}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!working) void send();
        }}
      >
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <Field label={t('page.rules.field.name')} help={names.join(', ')}>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t('page.rules.field.door')}>
              <Select
                value={door}
                onValueChange={(next) => setDoor(doors.find((d) => d === next) ?? 'openai_chat')}
                options={doors.map((value) => ({ value, label: t(`page.models.door.${value}`) }))}
              />
            </Field>
            <div className="flex min-w-0 flex-col">
              {(['stream', 'has_tools', 'has_images'] as const).map((flag) => (
                <Checkbox
                  key={flag}
                  label={t(`page.rules.field.${flag}`)}
                  checked={flags[flag]}
                  onCheckedChange={(on) => setFlags({ ...flags, [flag]: on === true })}
                />
              ))}
            </div>
            <Field label={t('page.rules.field.input_tokens')}>
              <NumberInput value={tokens} min={0} onValueChange={setTokens} />
            </Field>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Field label={t('page.rules.field.caller')}>
              <Select
                value={caller}
                onValueChange={(next) => setCaller(callers.find((c) => c === next) ?? 'user')}
                options={callers.map((value) => ({
                  value,
                  label: t(`page.rules.caller.${value}`),
                }))}
              />
            </Field>
            <Field label={t('page.rules.field.user_role')}>
              <Select
                value={role}
                onValueChange={setRole}
                options={[
                  { value: '-', label: t('common.none') },
                  ...roles.map((value) => ({ value, label: t(`common.role.${value}`) })),
                ]}
              />
            </Field>
            {groups.length > 0 && (
              <fieldset>
                <legend className="font-semibold">{t('page.rules.field.user_groups')}</legend>
                {groups.map((g) => (
                  <Checkbox
                    key={g.id}
                    label={g.name}
                    checked={member.includes(g.id)}
                    onCheckedChange={(on) =>
                      setMember((was) =>
                        on === true ? [...was, g.id] : was.filter((id) => id !== g.id),
                      )
                    }
                  />
                ))}
              </fieldset>
            )}
            <KeyValueInput
              label={t('page.rules.attributes')}
              value={attrs}
              onValueChange={setAttrs}
              labels={pairs}
            />
            {caller !== 'user' && (
              <Field label={t('page.rules.field.key_id')}>
                <Input value={key} onChange={(e) => setKey(e.target.value)} />
              </Field>
            )}
            <KeyValueInput
              label={t('page.rules.tags')}
              value={tags}
              onValueChange={setTags}
              labels={pairs}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {done && (
            <div role="status">
              <State tone={done.matched ? 'success' : 'info'}>
                {done.matched ? t('page.rules.someMatched') : t('page.rules.noneMatched')}
              </State>
            </div>
          )}
          <Button type="submit" loading={working}>
            {t('page.rules.tryIt')}
          </Button>
        </div>
      </form>
      <Refusal error={error} />
    </Card>
  );
}
