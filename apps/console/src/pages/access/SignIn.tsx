import { Button, Card, Field, Link, PageHeader, Select, Switch, TagInput } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { ApiError } from '../../api/client';
import { usePutSetting, useSettings } from '../../api/hooks/odin';
import type { components } from '../../api/generated/odin';
import { changedList, sameEntries } from '../../auth/changes';
import { useMember } from '../../auth/useMember';
import type { Change } from '../../auth/useProof';
import { PageState } from '../../shell/states';
import { Providers } from './Providers';

type Setting = components['schemas']['Setting'];

// The first factors. One of them stays on.
const ways = ['password', 'email_code', 'passkey'].map((way) => `heimdall.signin.${way}.enabled`);
const switches = [
  ...ways,
  'heimdall.signin.totp.enabled',
  'heimdall.signin.require_verified_email',
];
const POLICY = 'heimdall.registration.policy';
const NAMES = 'heimdall.token.attribute_names';
const word = (name: string) => name.split('.').slice(1, 3).join('_');

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((one) => typeof one === 'string') : [];

export default function SignIn({ title }: { title: string }) {
  const { t } = useTranslation();
  const settings = useSettings('heimdall');

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.signIn.text')} />
      <PageState
        query={settings}
        isEmpty={(data) => data.settings.length === 0}
        empty={{ text: t('page.signIn.empty') }}
        shape="table"
        what={t('page.signIn.notRead')}
      >
        {(data) => <Form settings={data.settings} reload={() => void settings.refetch()} />}
      </PageState>
      <Providers />
    </div>
  );
}

function Form({ settings, reload }: { settings: Setting[]; reload: () => void }) {
  const { t } = useTranslation();
  const me = useMember();
  const put = usePutSetting();
  // The list of attributes as it was when it was sent: a refused write takes nothing away that was typed.
  const [sent, setSent] = useState<Setting>();
  const find = (name: string) => settings.find((one) => one.name === name);
  const onWays = ways.filter((name) => find(name)?.value === true);
  const mayWrite = (setting: Setting) =>
    me.can('odin.settings.write') && (setting.write_role !== 'owner' || me.role === 'owner');
  // Each write names the version it was made from. A failed one is read again.
  const write = (setting: Setting, value: unknown, changes: Change[]) => {
    if (setting.name === NAMES) setSent(setting);
    put.mutate(
      {
        name: setting.name,
        value,
        if_version: setting.version,
        changes,
      },
      {
        onSuccess: () => setSent(undefined),
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'version_conflict') setSent(undefined);
          reload();
        },
      },
    );
  };
  const note = (setting: Setting) =>
    setting.locked ? <p className="text-small text-text-muted">{t('page.signIn.locked')}</p> : null;
  const policy = find(POLICY);
  const names = sent ?? find(NAMES);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!me.can('odin.settings.write') && (
        <p className="text-body text-text-muted">{t('page.signIn.viewOnly')}</p>
      )}
      <div className="grid min-w-0 grid-cols-1 gap-4">
        <Card title={t('page.signIn.ways')} description={t('page.signIn.waysText')}>
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {switches.map((name) => {
              const setting = find(name);
              if (!setting) return null;
              const label = t(`page.signIn.${word(name)}`);
              const on = setting.value === true;
              const last = on && onWays.length === 1 && onWays[0] === name;
              return (
                <li key={name} className="flex min-w-0 flex-col py-3 first:pt-0 last:pb-0">
                  {mayWrite(setting) ? (
                    <Switch
                      label={label}
                      checked={on}
                      disabled={setting.locked || last || put.isPending}
                      onCheckedChange={(next) =>
                        write(setting, next, [
                          { label, value: t(next ? 'common.on' : 'common.off') },
                        ])
                      }
                    />
                  ) : (
                    <p>
                      {t('page.signIn.state', {
                        way: label,
                        state: t(on ? 'common.on' : 'common.off'),
                      })}
                    </p>
                  )}
                  {last && mayWrite(setting) && (
                    <p className="text-small text-text-muted">{t('page.signIn.lastWay')}</p>
                  )}
                  {note(setting)}
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          {policy && (
            <Card title={t('page.signIn.accounts')}>
              {mayWrite(policy) ? (
                <Field label={t('page.signIn.registration')}>
                  <Select
                    value={String(policy.value)}
                    disabled={policy.locked || put.isPending}
                    onValueChange={(next) =>
                      next !== policy.value &&
                      write(policy, next, [
                        {
                          label: t('page.signIn.registration'),
                          value: t(`page.signIn.policy.${next}`),
                        },
                      ])
                    }
                    options={['closed', 'invite', 'open'].map((value) => ({
                      value,
                      label: t(`page.signIn.policy.${value}`),
                    }))}
                  />
                </Field>
              ) : (
                <p>
                  {t('page.signIn.state', {
                    way: t('page.signIn.registration'),
                    state: t(`page.signIn.policy.${String(policy.value)}`),
                  })}
                </p>
              )}
              <p className="text-small text-text-muted">
                {t('page.signIn.openNeeds')}{' '}
                <Link asChild>
                  <RouterLink to="/mail">{t('page.signIn.mail')}</RouterLink>
                </Link>
              </p>
              {note(policy)}
            </Card>
          )}
          {names && (
            <Card title={t('page.signIn.apps')}>
              {mayWrite(names) && !names.locked ? (
                <Attributes
                  key={names.version}
                  start={texts(names.value)}
                  busy={put.isPending}
                  onSave={(next) =>
                    write(
                      names,
                      next,
                      changedList(t, t('page.signIn.attributes'), texts(names.value), next),
                    )
                  }
                />
              ) : (
                <p>
                  {t('page.signIn.state', {
                    way: t('page.signIn.attributes'),
                    state: texts(names.value).join(', ') || t('common.none'),
                  })}
                </p>
              )}
              {note(names)}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Attributes({
  start,
  busy,
  onSave,
}: {
  start: string[];
  busy: boolean;
  onSave: (names: string[]) => void;
}) {
  const { t } = useTranslation();
  const [names, setNames] = useState(start);
  // Heimdall looks each name up, so their order means nothing.
  const changed = !sameEntries(start, names);
  return (
    <div data-keeps className="flex min-w-0 flex-col gap-3">
      <Field label={t('page.signIn.attributes')} help={t('page.signIn.attributesHelp')}>
        <TagInput
          value={names}
          onValueChange={setNames}
          labels={{
            remove: t('common.remove'),
            duplicate: t('page.signIn.duplicate'),
            empty: t('common.none'),
          }}
        />
      </Field>
      <div>
        <Button
          // The main action of the page only when there is something to save.
          variant={changed ? 'primary' : 'secondary'}
          loading={busy}
          disabled={!changed}
          onClick={() => onSave(names)}
        >
          {t('page.signIn.saveAttributes')}
        </Button>
      </div>
    </div>
  );
}
