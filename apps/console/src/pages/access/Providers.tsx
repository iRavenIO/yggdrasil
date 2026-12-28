// The outside sign-in providers, on the page of the ways of signing in.
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Drawer,
  Field,
  Input,
  Select,
  Switch,
  Textarea,
} from '@iraven/odin-ui';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import { providerKeys, route, useProviders, useReload } from '../../api/hooks/accounts';
import type { Provider } from '../../api/hooks/accounts';
import { useMember } from '../../auth/useMember';
import { changed, changedList } from '../../auth/changes';
import { useProof } from '../../auth/useProof';
import { PageState } from '../../shell/states';
import { lines } from './addresses';
import { Caution, Failure, OnOff } from './common';
import { DialogBody, DialogFoot } from './DialogForm';
import { useAct } from './useAct';

const KINDS = ['google', 'apple', 'microsoft', 'github', 'oidc'];

export function Providers() {
  const { t } = useTranslation();
  const me = useMember();
  const providers = useProviders();
  const may = me.can('heimdall.config.write');
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const back = `${window.location.origin}/heimdall/v1/signin/sso/callback`;
  return (
    <Card
      title={t('page.outside.title')}
      actions={may && <Button onClick={() => setAdding(true)}>{t('page.outside.add')}</Button>}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-small text-text-muted">{t('page.outside.redirect')}</p>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <code className="font-mono text-code break-all">{back}</code>
          <Button
            onClick={() =>
              void navigator.clipboard.writeText(back).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {t(copied ? 'common.copied' : 'page.outside.copy')}
          </Button>
        </div>
      </div>
      <PageState
        query={providers}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.outside.notRead')}
      >
        {(data) =>
          data.providers.length === 0 ? (
            <div className="border-t border-border pt-3 text-body">
              <p className="font-semibold">{t('page.outside.empty')}</p>
              <p className="text-text-muted">{t('page.outside.emptyText')}</p>
            </div>
          ) : (
            <ul className="flex min-w-0 flex-col divide-y divide-border border-t border-border">
              {data.providers.map((one) => (
                <One key={one.id} provider={one} may={may} />
              ))}
            </ul>
          )
        }
      </PageState>
      {adding && <Editor onClose={() => setAdding(false)} />}
    </Card>
  );
}

function One({ provider, may }: { provider: Provider; may: boolean }) {
  const { t } = useTranslation();
  const prove = useProof();
  const reload = useReload(providerKeys);
  const act = useAct();
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<string>();
  const path = route('providers', provider.id);
  return (
    <li className="flex min-w-0 flex-col gap-2 py-3 text-body last:pb-0">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold wrap-anywhere">
            <bdi>{provider.name}</bdi>
          </h3>
          <p className="text-small break-all text-text-muted">
            {t(`page.outside.kinds.${provider.kind}`)} {provider.issuer}
          </p>
        </div>
        {!may && <OnOff on={provider.enabled} />}
      </div>
      <Failure error={act.error} />
      {result && <p role="status">{result}</p>}
      {may && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full md:me-auto md:w-auto">
            <Switch
              label={t('page.outside.enabled')}
              checked={provider.enabled}
              disabled={act.busy}
              onCheckedChange={(enabled) =>
                void act.act(async () => {
                  try {
                    const word = t(enabled ? 'common.on' : 'common.off');
                    await prove(
                      [
                        { label: t('page.outside.name'), value: provider.name },
                        { label: t('page.outside.enabled'), value: word },
                      ],
                      () =>
                        api<unknown>('PATCH', path, {
                          body: { version: provider.version, enabled },
                        }),
                    );
                  } finally {
                    await reload();
                  }
                })
              }
            />
          </div>
          <Button
            disabled={act.busy}
            onClick={() =>
              void act.act(async () => {
                setResult(undefined);
                const answer = await api<{ ok: boolean; reason?: string }>('POST', `${path}/test`);
                setResult(
                  answer.ok
                    ? t('page.outside.passed')
                    : t('page.outside.failed', { reason: answer.reason ?? '' }),
                );
              })
            }
          >
            {t('page.outside.test')}
          </Button>
          <Button onClick={() => setEditing(true)}>{t('page.outside.edit')}</Button>
          <ConfirmDialog
            title={t('page.outside.delete')}
            description={t('page.outside.deleteText')}
            name={provider.name}
            trigger={<Button variant="danger">{t('page.outside.delete')}</Button>}
            onConfirm={() =>
              act.act(async () => {
                await api<unknown>('DELETE', path);
                await reload();
              })
            }
            labels={{
              prompt: (one) => t('common.typeToConfirm', { name: one }),
              confirm: t('page.outside.delete'),
              cancel: t('common.cancel'),
              close: t('common.cancel'),
            }}
          />
        </div>
      )}
      {editing && <Editor provider={provider} onClose={() => setEditing(false)} />}
    </li>
  );
}

function Editor({ provider, onClose }: { provider?: Provider; onClose: () => void }) {
  const { t } = useTranslation();
  const prove = useProof();
  const reload = useReload(providerKeys);
  const save = useAct();
  const [kind, setKind] = useState<string>(provider?.kind ?? 'oidc');
  const [name, setName] = useState(provider?.name ?? '');
  const [issuer, setIssuer] = useState(provider?.issuer ?? '');
  const [client, setClient] = useState(provider?.client_id ?? '');
  const [scopes, setScopes] = useState(provider?.scopes ?? 'openid email profile');
  const [domains, setDomains] = useState(provider?.allowed_domains.join('\n') ?? '');
  const [join, setJoin] = useState(provider?.join_verified_email ?? false);
  // The secret stays in its field: only that something is typed is known to the page.
  const secret = useRef<HTMLTextAreaElement>(null);
  const [typed, setTyped] = useState(false);
  const [shown, setShown] = useState(false);
  const named = save.error instanceof ApiError ? detail(save.error.details, 'field') : '';
  const wrong = (field: string) => (named === field ? t('page.clients.wrong.server') : undefined);
  const conflict = save.error instanceof ApiError && save.error.code === 'version_conflict';
  // A new provider needs its secret; an old one keeps the one it has.
  const filled =
    Boolean(name.trim() && client.trim()) &&
    (Boolean(provider) || (typed && (kind !== 'oidc' || Boolean(issuer.trim()))));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save.act(async () => {
      const value = secret.current?.value ?? '';
      const body = {
        name,
        client_id: client,
        scopes,
        allowed_domains: lines(domains),
        join_verified_email: join,
        ...(value && { client_secret: value }),
      };
      const words = (text: string) => text.split(/\s+/).filter(Boolean);
      const yes = (on: boolean) => t(on ? 'page.rules.yes' : 'page.rules.no');
      const changes = [
        // By the name it has now, so that a new name does not make it look like another.
        {
          label: t(provider ? 'page.outside.save' : 'page.outside.add'),
          value: provider ? provider.name : name,
        },
        ...(provider
          ? changed(t('page.outside.name'), provider.name, name)
          : changed(t('page.outside.kind'), undefined, t(`page.outside.kinds.${kind}`))),
        ...(!provider && kind === 'oidc'
          ? changed(t('page.outside.issuer'), undefined, issuer)
          : []),
        ...changed(t('page.outside.clientId'), provider?.client_id, client),
        ...(value ? changed(t('page.outside.secret'), undefined, t('page.proof.secret')) : []),
        ...changedList(
          t,
          t('page.outside.scopes'),
          provider && words(provider.scopes),
          words(scopes),
        ),
        ...changedList(t, t('page.proof.domains'), provider?.allowed_domains, body.allowed_domains),
        ...changed(
          t('page.outside.join'),
          provider && yes(provider.join_verified_email),
          yes(join),
        ),
      ];
      try {
        await prove(changes, () =>
          provider
            ? api<unknown>('PATCH', route('providers', provider.id), {
                body: { ...body, version: provider.version },
              })
            : api<unknown>('POST', route('providers'), {
                body: { ...body, kind, ...(kind === 'oidc' && { issuer }) },
              }),
        );
      } catch (thrown) {
        await reload();
        throw thrown;
      }
      if (secret.current) secret.current.value = '';
      await reload();
      onClose();
    });
  };
  return (
    <Drawer
      open
      onOpenChange={() => !save.busy && onClose()}
      title={t(provider ? 'page.outside.edit' : 'page.outside.add')}
      labels={{ close: t('common.cancel') }}
    >
      <form
        noValidate
        aria-label={t(provider ? 'page.outside.edit' : 'page.outside.add')}
        onSubmit={submit}
        className="flex min-w-0 flex-col gap-4"
      >
        <DialogBody drawer>
          {!provider && (
            <Field label={t('page.outside.kind')} error={wrong('kind')}>
              <Select
                value={kind}
                onValueChange={setKind}
                options={KINDS.map((value) => ({ value, label: t(`page.outside.kinds.${value}`) }))}
              />
            </Field>
          )}
          <Field label={t('page.outside.name')} error={wrong('name')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {!provider && kind === 'oidc' && (
            <Field label={t('page.outside.issuer')} error={wrong('issuer')}>
              <Input type="url" value={issuer} onChange={(e) => setIssuer(e.target.value)} />
            </Field>
          )}
          <Field label={t('page.outside.clientId')} error={wrong('client_id')}>
            <Input value={client} onChange={(e) => setClient(e.target.value)} />
          </Field>
          <Field
            label={t('page.outside.secret')}
            help={t(provider ? 'page.outside.secretKept' : 'page.outside.secretHelp')}
            error={wrong('client_secret')}
          >
            <Textarea
              ref={secret}
              className={shown ? undefined : '[-webkit-text-security:disc]'}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setTyped(e.target.value !== '')}
            />
          </Field>
          <Checkbox
            label={t('page.outside.showSecret')}
            checked={shown}
            onCheckedChange={(on) => setShown(on === true)}
          />
          {provider && typed && <Caution role="alert">{t('page.outside.replaces')}</Caution>}
          <Field label={t('page.outside.scopes')} error={wrong('scopes')}>
            <Input value={scopes} onChange={(e) => setScopes(e.target.value)} />
          </Field>
          <Field label={t('page.outside.domains')} error={wrong('allowed_domains')}>
            <Textarea value={domains} onChange={(e) => setDomains(e.target.value)} />
          </Field>
          <Checkbox
            label={t('page.outside.join')}
            checked={join}
            onCheckedChange={(on) => setJoin(on === true)}
          />
          {conflict ? (
            <Caution role="alert">{t('page.settings.conflict')}</Caution>
          ) : (
            <Failure error={save.error} />
          )}
        </DialogBody>
        <DialogFoot onClose={onClose} disabled={save.busy}>
          <Button
            type="submit"
            variant="primary"
            loading={save.busy}
            disabled={!filled || save.busy}
          >
            {t('page.outside.save')}
          </Button>
        </DialogFoot>
      </form>
    </Drawer>
  );
}
