// The first owner. The setup code and the password stay in their
// inputs until they are sent: no state, storage, address, cache or log holds them.
import { Button, Input } from '@iraven/odin-ui';
import { useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import type { Auth } from '../../auth/oidc';
import { Actions, Ask, detail, Failure, Told, useSend, Wrong } from './common';
import { Frame, Question } from './Frame';

export const fields = ['setup_code', 'email', 'display_name', 'password'] as const;
type Name = (typeof fields)[number];

const types: Record<Name, { type: string; autoComplete: string }> = {
  setup_code: { type: 'text', autoComplete: 'off' },
  email: { type: 'email', autoComplete: 'email' },
  display_name: { type: 'text', autoComplete: 'name' },
  password: { type: 'password', autoComplete: 'new-password' },
};

export function FirstOwner({ auth }: { auth: Auth }) {
  const { t } = useTranslation();
  const who = useSyncExternalStore(auth.subscribe, auth.state);
  const { busy, error, send } = useSend();
  const [wrong, setWrong] = useState<Partial<Record<Name, string>>>({});
  const [made, setMade] = useState(false);
  const signIn = () => void auth.signIn('/console/');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (name: Name) => String(data.get(name) ?? '');
    const body = {
      setup_code: value('setup_code').trim(),
      email: value('email').trim(),
      password: value('password'),
      display_name: value('display_name').trim(),
    };
    const found: Partial<Record<Name, string>> = {};
    for (const name of fields)
      if (!body[name]) found[name] = t(`page.install.owner.missing.${name}`);
    const length = [...body.password].length;
    if (length > 0 && (length < 10 || length > 256)) {
      found.password = t('page.install.owner.wrong.password');
    }
    setWrong(found);
    if (Object.keys(found).length > 0) return;
    void send('create', async () => {
      await api<unknown>('POST', '/heimdall/v1/install/first-owner', { body });
      form.reset();
      setMade(true);
      signIn();
    });
  };

  const refused =
    error?.code === 'setup_code_invalid'
      ? 'setup_code'
      : error?.code === 'invalid_request'
        ? fields.find((name) => name === detail(error, 'field'))
        : undefined;

  if (made) {
    return (
      <Frame current="owner">
        <Question id="owner" />
        <Told tone="success" word={t('page.install.done')}>
          {t('page.install.owner.made')}
        </Told>
        {who.status === 'loading' && who.error && <Failure error={who.error} />}
        <Actions>
          <Button variant="primary" onClick={signIn}>
            {t('page.install.signIn')}
          </Button>
        </Actions>
      </Frame>
    );
  }
  return (
    <Frame current="owner">
      <Question id="owner" />
      <form noValidate onSubmit={submit} className="flex min-w-0 grow flex-col gap-4">
        {Object.keys(wrong).length > 1 && (
          <Wrong>{t('page.install.owner.several', { n: Object.keys(wrong).length })}</Wrong>
        )}
        {fields.map((name) => (
          <Ask
            key={name}
            label={t(`page.install.owner.label.${name}`)}
            help={
              name === 'setup_code' || name === 'password'
                ? t(`page.install.owner.help.${name}`)
                : undefined
            }
            error={
              wrong[name] ?? (refused === name ? t(`page.install.owner.wrong.${name}`) : undefined)
            }
          >
            <Input name={name} {...types[name]} required />
          </Ask>
        ))}
        {error && !refused && <Failure error={error} />}
        <Actions>
          {error?.code === 'owner_exists' && (
            <Button onClick={signIn}>{t('page.install.signIn')}</Button>
          )}
          <Button type="submit" variant="primary" loading={busy !== undefined}>
            {t('page.install.owner.create')}
          </Button>
        </Actions>
      </form>
    </Frame>
  );
}
