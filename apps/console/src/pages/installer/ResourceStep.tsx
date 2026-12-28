// The object store, the trace store and mail.
import { Checkbox, Input, Radio, SecretInput } from '@iraven/odin-ui';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../api/client';
import { useOdinSettings, useResources } from '../../api/hooks/install';
import type { Resource, Setting } from '../../api/hooks/install';
import { useProof } from '../../auth/useProof';
import { isRecord } from '../../shell/read';
import {
  Actions,
  Ask,
  Button,
  Changed,
  detail,
  Failure,
  Loaded,
  Passed,
  Refused,
  Told,
  Trial,
  useInInstaller,
  useSend,
} from './common';

type Kind = 'text' | 'number' | 'bool' | 'secret' | 'encryption';

type Name = 'object_store' | 'trace_store' | 'mail';

export const shapes: Record<Name, [string, Kind][]> = {
  object_store: [
    ['endpoint', 'text'],
    ['region', 'text'],
    ['bucket', 'text'],
    ['access_key', 'text'],
    ['secret_key', 'secret'],
    ['path_style', 'bool'],
  ],
  trace_store: [
    ['endpoint', 'text'],
    ['user', 'text'],
    ['password', 'secret'],
    ['secure', 'bool'],
  ],
  mail: [
    ['host', 'text'],
    ['port', 'number'],
    ['user', 'text'],
    ['password', 'secret'],
    ['encryption', 'encryption'],
    ['from_address', 'text'],
    ['from_name', 'text'],
  ],
};
type Values = Record<string, string | boolean>;

/** A value that is longer than its field is written out under it. */
const whole = (kind: Kind, value: string | boolean | undefined) =>
  kind === 'text' && String(value).length > 60 ? String(value) : undefined;

/** Where the stored secret may go, as the server judges it. */
function place(name: Name, values: Values): string {
  const text = (field: string) => String(values[field] ?? '');
  if (name === 'mail') return `${text('host')}|${text('port')}|${text('encryption')}`;
  if (name === 'trace_store') return `${text('endpoint')}|${text('secure')}`;
  try {
    const url = new URL(text('endpoint'));
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    const host = `${url.protocol}|${url.hostname}|${port}`;
    return values['path_style'] ? host : `${host}|${text('bucket')}`;
  } catch {
    return `?${text('endpoint')}`;
  }
}

export function ResourceStep({
  name,
  locked,
  saved,
  mayTest = true,
  maySave = true,
}: {
  name: Name;
  locked: boolean;
  saved: () => Promise<void>;
  /** The permissions of the member; the installer's owner has both. */
  mayTest?: boolean;
  maySave?: boolean;
}) {
  const { t } = useTranslation();
  const resources = useResources();
  const settings = useOdinSettings();
  const [conflict, setConflict] = useState(false);
  // From the moment that it is sent, the form stays as it was drawn, whatever is read meanwhile, until
  // it is saved or somebody else's change is read. A refused write takes nothing away that was typed.
  const [sent, setSent] = useState<{
    key: string;
    resource: Resource;
    settings: Setting[];
    /** It was not saved. */
    failed?: boolean;
  }>();
  const now = resources.data?.resources.find((one) => one.name === name);
  // The write sends every field, so what somebody else saved meanwhile would go unseen.
  const isOld =
    sent?.failed === true &&
    now !== undefined &&
    JSON.stringify(now.fields) !== JSON.stringify(sent.resource.fields);
  const reload = () => {
    setSent(undefined);
    setConflict(true);
    void resources.refetch();
    void settings.refetch();
  };
  return (
    <>
      {conflict && <Changed />}
      {isOld && (
        <Told
          tone="warning"
          alert
          word={t('page.install.changed')}
          more={
            <Button onClick={() => setSent(undefined)}>{t('page.install.meanwhileShow')}</Button>
          }
        >
          {t('page.install.meanwhile')}
        </Told>
      )}
      <Loaded queries={sent ? [] : [resources, settings]}>
        {() => {
          const drawn =
            sent ??
            (now && {
              key: `${resources.dataUpdatedAt}-${settings.dataUpdatedAt}`,
              resource: now,
              settings: settings.data?.settings ?? [],
            });
          if (!drawn) {
            return <Failure error={new ApiError(0, 'not_found', '')} />;
          }
          return (
            <Form
              // What was read anew replaces what was typed.
              key={drawn.key}
              name={name}
              resource={drawn.resource}
              settings={drawn.settings}
              locked={locked}
              sending={() => setSent({ ...drawn, failed: false })}
              failed={() => {
                setSent((one) => one && { ...one, failed: true });
                // It is not read again by itself, and somebody else may have saved meanwhile.
                void resources.refetch();
              }}
              saved={async () => {
                await saved();
                setSent(undefined);
              }}
              reload={reload}
              mayTest={mayTest}
              maySave={maySave}
            />
          );
        }}
      </Loaded>
    </>
  );
}

function Form({
  name,
  resource,
  settings,
  locked,
  sending,
  failed: notSaved,
  saved,
  reload,
  mayTest,
  maySave,
}: {
  name: Name;
  resource: Resource;
  settings: Setting[];
  locked: boolean;
  /** Said before the write goes out. */
  sending: () => void;
  /** Said when it was not saved. */
  failed: () => void;
  saved: () => Promise<void>;
  reload: () => void;
  mayTest: boolean;
  maySave: boolean;
}) {
  const { t, i18n } = useTranslation();
  const fields = shapes[name];
  const read = (field: string) => resource.fields[field];
  const [stored] = useState<Values>(() =>
    Object.fromEntries(
      fields
        .filter(([, kind]) => kind !== 'secret')
        .map(([field, kind]) => [
          field,
          kind === 'bool' ? read(field) === true : String(read(field) ?? ''),
        ]),
    ),
  );
  const [values, setValues] = useState(stored);
  const [secret, setSecret] = useState('');
  const [passed, setPassed] = useState<number>();
  const installing = useInInstaller();
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const { busy, error, last, send, clear } = useSend();
  const prove = useProof();

  const isLocked = (field: string) =>
    settings.some((one) => one.name === `odin.resource.${name}.${field}` && one.locked);
  const held = fields.find(([, kind]) => kind === 'secret')![0];
  const value = read(held);
  const isSet = isRecord(value) && value['is_set'] === true;
  const moved = isSet && place(name, values) !== place(name, stored);

  const forget = () => {
    setPassed(undefined);
    setWrong({});
    clear();
  };
  const change = (field: string, next: string | boolean) => {
    const after = { ...values, [field]: next };
    // A secret typed for one place is never left, unseen, for another.
    if (isSet && (place(name, after) !== place(name, stored)) !== moved) setSecret('');
    setValues(after);
    forget();
  };

  const run = (action: 'test' | 'save') => {
    const found: Record<string, string> = {};
    const body: Record<string, unknown> = {};
    for (const [field, kind] of fields) {
      if (isLocked(field)) continue;
      if (kind === 'secret') {
        if (secret) body[field] = secret;
        else if (moved) found[field] = t('page.install.secretAgain');
      } else if (kind === 'number') {
        const port = Number(values[field]);
        if (Number.isInteger(port) && port >= 1 && port <= 65535) body[field] = port;
        else found[field] = t('page.install.port');
      } else {
        body[field] = values[field];
      }
    }
    setWrong(found);
    setPassed(undefined);
    clear();
    if (Object.keys(found).length > 0) return;
    const words = (kind: Kind, sent: unknown) =>
      kind === 'secret'
        ? t('page.proof.secret')
        : kind === 'bool'
          ? t(sent === true ? 'common.on' : 'common.off')
          : kind === 'encryption'
            ? t(`page.install.encryption.${String(sent)}`)
            : String(sent);
    const changes = fields
      .filter(([field]) => field in body)
      .map(([field, kind]) => ({
        label: t(`page.install.field.${name}.${field}`),
        value: words(kind, body[field]),
      }));
    void send(action, async () => {
      const path = `/odin/v1/resources/${name}`;
      try {
        if (action === 'test') {
          const start = performance.now();
          await api<unknown>('POST', `${path}/test`, { body });
          setPassed(performance.now() - start);
        } else {
          sending();
          await prove(changes, () => api<unknown>('PUT', path, { body }));
          setSecret('');
          await saved();
        }
      } catch (thrown) {
        if (thrown instanceof ApiError && thrown.code === 'version_conflict') reload();
        else if (action === 'save') notSaved();
        throw thrown;
      }
    });
  };

  // The server names the field alone, or the whole setting.
  const named = (detail(error, 'field') || detail(error, 'name')).replace(
    `odin.resource.${name}.`,
    '',
  );
  const atField = fields.some(([field]) => field === named) ? named : '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mayTest) run(locked || !maySave ? 'test' : 'save');
  };

  const failed = error && error.code !== 'version_conflict' ? error : undefined;
  const before = resource.last_test;
  const test = (
    <Button
      loading={busy === 'test'}
      disabled={!mayTest || busy !== undefined}
      onClick={() => run('test')}
    >
      {t(passed === undefined ? 'page.install.test' : 'page.install.testAgain')}
    </Button>
  );
  // One result at a time: that of now, or else the last one that is known.
  const went =
    passed !== undefined ? (
      <Passed ms={passed} />
    ) : failed && last === 'test' ? (
      <Refused error={failed} />
    ) : installing && !busy && before && !before.ok ? (
      <Told tone="warning" word={t('page.install.lastFailedWord')}>
        {i18n.exists(`page.install.cause.${before.cause}`)
          ? t(`page.install.cause.${before.cause}`)
          : before.cause}
      </Told>
    ) : null;

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 grow flex-col gap-4 *:max-w-full">
      {fields.map(([field, kind]) => {
        const fixed = locked || !mayTest || isLocked(field);
        const label = t(`page.install.field.${name}.${field}`);
        const help = fixed
          ? t('page.install.locked')
          : kind === 'secret' && moved
            ? t('page.install.secretAgain')
            : undefined;
        const problem =
          wrong[field] ??
          (atField === field && error
            ? i18n.exists(`errors.${error.code}`)
              ? t(`errors.${error.code}`)
              : error.message
            : undefined);
        if (kind === 'bool') {
          return (
            <div key={field}>
              <Checkbox
                label={label}
                checked={values[field] === true}
                disabled={fixed}
                onCheckedChange={(next) => change(field, next === true)}
              />
              {fixed && <p className="text-small text-text-muted">{help}</p>}
            </div>
          );
        }
        return (
          <Ask key={field} label={label} help={help ?? whole(kind, values[field])} error={problem}>
            {kind === 'secret' ? (
              fixed ? (
                <Input disabled value={isSet ? t('page.install.kept') : ''} />
              ) : (
                <SecretInput
                  key={String(moved)}
                  saved={isSet && !moved}
                  onValueChange={(draft) => {
                    setSecret(draft);
                    forget();
                  }}
                  labels={{
                    saved: t('page.install.kept'),
                    replace: t('page.install.replace'),
                    keep: t('page.install.keep'),
                  }}
                />
              )
            ) : kind === 'encryption' ? (
              <Radio
                value={String(values[field])}
                disabled={fixed}
                onValueChange={(next) => change(field, next)}
                options={['starttls', 'tls', 'none'].map((one) => ({
                  value: one,
                  label: t(`page.install.encryption.${one}`),
                }))}
              />
            ) : (
              <Input
                type={kind}
                value={String(values[field])}
                disabled={fixed}
                onChange={(event) => change(field, event.target.value)}
              />
            )}
          </Ask>
        );
      })}
      {installing ? <Trial button={test}>{went}</Trial> : went}
      {failed && last !== 'test' && <Failure error={failed} />}
      <Actions main={!locked && maySave}>
        {!installing && test}
        {!locked && maySave && (
          <Button
            type="submit"
            variant={installing ? 'primary' : 'secondary'}
            loading={busy === 'save'}
            disabled={busy !== undefined}
          >
            {t(installing ? 'page.install.saveOn' : 'page.install.save')}
          </Button>
        )}
      </Actions>
    </form>
  );
}
