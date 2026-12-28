// The applications that sign users in.
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  Input,
  Link,
  PageHeader,
  SecretOnce,
  Select,
  State,
  Switch,
  Textarea,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { api, ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import { clientKeys, route, useClients, useReload } from '../../api/hooks/accounts';
import type { Client } from '../../api/hooks/accounts';
import { useMember } from '../../auth/useMember';
import { changed, changedList } from '../../auth/changes';
import { useProof } from '../../auth/useProof';
import { Empty, PageState } from '../../shell/states';
import { lines, originProblem, redirectProblem } from './addresses';
import { Caution, Facts, Failure, OnOff, wideName } from './common';
import { DialogBody, DialogFoot } from './DialogForm';
import { SCOPES, ScopeName, Scopes } from './scopes';
import { useAct } from './useAct';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useAsked } from '../../shell/useAsked';

export default function Clients({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const clients = useClients();
  // Held only until its dialog closes, and never in the cache of queries.
  const [secret, setSecret] = useState<string | null>(null);
  const may = me.can('heimdall.config.write');
  const [adding, setAdding] = useAsked(may);
  const add = may ? (
    <Button variant="primary" onClick={() => setAdding(true)}>
      {t('page.clients.add')}
    </Button>
  ) : undefined;
  const addFirst = may && <Button onClick={() => setAdding(true)}>{t('page.clients.add')}</Button>;
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${wideName}`}>
      {!clients.data?.clients.some((client) => client.id === id) && (
        <PageHeader
          title={title}
          description={
            <>
              {t('page.clients.text')} {!may && <span>{t('page.clients.viewOnly')}</span>}
            </>
          }
          actions={id ? undefined : add}
        />
      )}
      {adding && <Editor onClose={() => setAdding(false)} onSecret={setSecret} />}
      <PageState
        query={clients}
        isEmpty={(data) => !id && data.clients.length === 0}
        empty={{
          title: t('page.clients.empty'),
          text: t('page.clients.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.clients.notRead')}
      >
        {(data) => {
          if (!id) return <List clients={data.clients} title={title} />;
          const client = data.clients.find((one) => one.id === id);
          return client ? (
            <One key={client.id} client={client} may={may} onSecret={setSecret} list={title} />
          ) : (
            <Empty
              text={t('page.clients.missing')}
              action={
                <Link asChild>
                  <RouterLink to="/clients">{t('page.clients.all')}</RouterLink>
                </Link>
              }
            />
          );
        }}
      </PageState>
      <SecretOnce
        secret={secret}
        onClose={() => setSecret(null)}
        labels={{
          title: t('page.clients.secretTitle'),
          warning: t('page.clients.secretWarning'),
          secret: t('page.clients.secret'),
          copy: t('page.clients.copy'),
          copied: t('common.copied'),
          copyFailed: t('common.copyFailed'),
          done: t('page.clients.done'),
        }}
      />
    </div>
  );
}

function List({ clients, title }: { clients: Client[]; title: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const columns: ColumnDef<Client>[] = [
    {
      id: 'name',
      header: t('page.clients.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <Link asChild>
            <RouterLink
              className="font-semibold"
              to={`/clients/${encodeURIComponent(row.original.id)}`}
            >
              <bdi>{row.original.name}</bdi>
            </RouterLink>
          </Link>
          {row.original.own_app && <State tone="info">{t('page.clients.ownApp.badge')}</State>}
        </span>
      ),
    },
    {
      id: 'kind',
      header: t('page.clients.kind'),
      cell: ({ row }) => t(`page.clients.kinds.${row.original.kind}`),
    },
    {
      id: 'redirects',
      header: t('page.clients.redirects'),
      cut: true,
      cell: ({ row }) => row.original.redirect_uris.join(', ') || t('common.none'),
    },
    {
      id: 'state',
      header: t('page.clients.signIns'),
      onCard: 'state',
      cell: ({ row }) => <OnOff on={row.original.enabled} />,
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={clients}
      rowId={(one) => one.id}
      onRowOpen={(one) => void navigate(`/clients/${encodeURIComponent(one.id)}`)}
      empty={{ title: t('page.clients.empty') }}
      labels={{ table: title }}
    />
  );
}

function One({
  client,
  may,
  onSecret,
  list,
}: {
  client: Client;
  may: boolean;
  onSecret: (secret: string) => void;
  /** The word of the list. */
  list: string;
}) {
  const { t } = useTranslation();
  const prove = useProof();
  const me = useMember();
  const navigate = useNavigate();
  const reload = useReload(clientKeys);
  const act = useAct();
  const [editing, setEditing] = useState(false);
  // Heimdall refuses every change of its own and of the deployment's clients.
  const fixed = client.first_party || client.tool;
  const path = route('clients', client.id);
  const confirm = (name: string) => ({
    prompt: (one: string) => t('common.typeToConfirm', { name: one }),
    confirm: name,
    cancel: t('common.cancel'),
    close: t('common.cancel'),
  });
  // Every change of an application marked as the installation's own is the owner's alone.
  const ownersOnly = client.own_app && me.role !== 'owner';
  const change = may && !fixed && !ownersOnly;
  const addresses = (['redirect_uris', 'logout_uris', 'allowed_origins'] as const).filter(
    (field) => field === 'redirect_uris' || client[field].length > 0,
  );
  return (
    <section aria-label={client.name} className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/clients', label: list }}
        id={client.id}
        name={client.name}
        {...(!change && { line: <OnOff on={client.enabled} /> })}
        actions={
          change && (
            <>
              {client.kind === 'confidential' && (
                <ConfirmDialog
                  title={t('page.clients.newSecret')}
                  description={t('page.clients.newSecretText')}
                  name={client.name}
                  trigger={<Button>{t('page.clients.newSecret')}</Button>}
                  onConfirm={() =>
                    act.act(async () => {
                      const changes = [{ label: client.name, value: t('page.clients.newSecret') }];
                      const answer = await prove(changes, () =>
                        api<Client>('POST', route('clients', client.id, 'secret')),
                      );
                      if (answer.secret) onSecret(answer.secret);
                    })
                  }
                  labels={confirm(t('page.clients.newSecret'))}
                />
              )}
              <Button onClick={() => setEditing(true)}>{t('page.clients.edit')}</Button>
            </>
          )
        }
      />
      <Failure error={act.error} />
      <Card title={t('page.clients.signIns')}>
        {client.first_party && <p>{t('page.clients.firstParty')}</p>}
        {client.tool && <p>{t('page.clients.tool')}</p>}
        {client.own_app && <p>{t('page.clients.ownApp.gives')}</p>}
        {ownersOnly && <p>{t('page.clients.ownApp.ownerOnly')}</p>}
        {change && (
          <Switch
            label={t('page.clients.enabled')}
            checked={client.enabled}
            disabled={act.busy}
            onCheckedChange={(enabled) =>
              void act.act(async () => {
                try {
                  const word = t(enabled ? 'common.on' : 'common.off');
                  await prove(
                    [
                      { label: t('page.clients.name'), value: client.name },
                      { label: t('page.clients.enabled'), value: word },
                    ],
                    () =>
                      api<unknown>('PATCH', path, {
                        body: { version: client.version, enabled },
                      }),
                  );
                } finally {
                  await reload();
                }
              })
            }
          />
        )}
        {!client.enabled && <Caution>{t('page.clients.off')}</Caution>}
        <Facts
          of={[
            [t('page.clients.kind'), t(`page.clients.kinds.${client.kind}`)],
            [
              t('page.clients.direct'),
              t(client.direct_signin ? 'page.rules.yes' : 'page.rules.no'),
            ],
          ]}
        />
      </Card>
      <div className="grid min-w-0 grid-cols-1 gap-4 wide:grid-cols-2">
        <Card title={t('page.clients.addresses')}>
          <Facts
            single
            of={addresses.map((field) => [
              t(`page.clients.fields.${field}`),
              client[field].length === 0 ? (
                t('common.none')
              ) : (
                <ul
                  key={field}
                  aria-label={t(`page.clients.fields.${field}`)}
                  className="flex flex-col gap-1 break-all"
                >
                  {client[field].map((one) => (
                    <li key={one}>{one}</li>
                  ))}
                </ul>
              ),
            ])}
          />
        </Card>
        <Card title={t('page.clients.scopes')}>
          <ul aria-label={t('page.clients.scopes')} className="flex list-disc flex-col gap-1 ps-4">
            {client.scopes.map((scope) => (
              <li key={scope} className="wrap-anywhere">
                <ScopeName scope={scope} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {change && (
        <Card
          title={t('page.clients.delete')}
          description={t('page.clients.deleteText')}
          actions={
            <ConfirmDialog
              title={t('page.clients.delete')}
              description={t('page.clients.deleteText')}
              name={client.name}
              trigger={<Button variant="danger">{t('page.clients.delete')}</Button>}
              onConfirm={() =>
                act.act(async () => {
                  await api<unknown>('DELETE', path);
                  await reload();
                  void navigate('/clients');
                })
              }
              labels={confirm(t('page.clients.delete'))}
            />
          }
        />
      )}
      {editing && <Editor client={client} onClose={() => setEditing(false)} onSecret={onSecret} />}
    </section>
  );
}

type Field3 = 'redirect_uris' | 'logout_uris' | 'allowed_origins';

function Editor({
  client,
  onClose,
  onSecret,
}: {
  client?: Client;
  onClose: () => void;
  onSecret: (secret: string) => void;
}) {
  const { t } = useTranslation();
  const prove = useProof();
  const reload = useReload(clientKeys);
  const save = useAct();
  const [name, setName] = useState(client?.name ?? '');
  const [picked, setKind] = useState<string>(client?.kind ?? 'public');
  const [direct, setDirect] = useState(client?.direct_signin ?? false);
  const owner = useMember().role === 'owner';
  const marked = client?.own_app ?? false;
  // What was chosen here, with the mark it was chosen against. A choice made against another mark
  // than the server now holds counts for nothing, so the switch follows the server.
  const [choice, setChoice] = useState<{ on: boolean; against: boolean }>();
  const chosen = choice?.against === marked ? choice.on : undefined;
  const own = chosen ?? marked;
  const setOwn = (on: boolean) => setChoice({ on, against: marked });
  const kind = own ? 'public' : picked;
  // Whether taking the mark off is being asked about.
  const [asking, setAsking] = useState(false);
  const [scopes, setScopes] = useState<string[]>(client?.scopes ?? SCOPES.slice(0, 4));
  const [text, setText] = useState<Record<Field3, string>>({
    redirect_uris: client?.redirect_uris.join('\n') ?? '',
    logout_uris: client?.logout_uris.join('\n') ?? '',
    allowed_origins: client?.allowed_origins.join('\n') ?? '',
  });
  const named = save.error instanceof ApiError ? detail(save.error.details, 'field') : '';

  const wrong = (field: Field3): string | undefined => {
    const all = lines(text[field]);
    if (all.length > 10) return t('page.clients.wrong.many');
    const judge = field === 'allowed_origins' ? originProblem : redirectProblem;
    for (const one of all) {
      const why = judge(one);
      if (why) return t(`page.clients.wrong.${why}`, { address: one });
    }
    return named === field ? t('page.clients.wrong.server') : undefined;
  };
  const fields: Field3[] = ['redirect_uris', 'logout_uris', 'allowed_origins'];
  const local = fields.some((field) => {
    const judge = field === 'allowed_origins' ? originProblem : redirectProblem;
    return lines(text[field]).length > 10 || lines(text[field]).some((one) => judge(one));
  });
  const conflict = save.error instanceof ApiError && save.error.code === 'version_conflict';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save.act(async () => {
      const body = {
        name,
        kind,
        direct_signin: direct || own,
        // Sent only when it changes; only an owner can change it.
        ...(chosen !== undefined && chosen !== marked && { own_app: chosen }),
        scopes: [...new Set(['openid', ...scopes])],
        redirect_uris: lines(text.redirect_uris),
        logout_uris: lines(text.logout_uris),
        allowed_origins: lines(text.allowed_origins),
      };
      // All that is sent and is not as it was: a person must see it before they confirm.
      const yes = (on: boolean) => t(on ? 'page.rules.yes' : 'page.rules.no');
      const kindOf = (one: string) => t(`page.clients.kinds.${one}`);
      const changes = [
        // By the name it has now, so that a new name does not make it look like another.
        {
          label: t(client ? 'page.clients.save' : 'page.clients.add'),
          value: client ? client.name : name,
        },
        ...(client ? changed(t('page.clients.name'), client.name, name) : []),
        ...changed(t('page.clients.kind'), client && kindOf(client.kind), kindOf(body.kind)),
        ...(body.own_app === undefined
          ? []
          : changed(t('page.clients.ownApp.label'), undefined, yes(body.own_app))),
        ...changed(
          t('page.clients.direct'),
          client && yes(client.direct_signin),
          yes(body.direct_signin),
        ),
        ...changedList(t, t('page.clients.scopes'), client?.scopes, body.scopes),
        ...fields.flatMap((field) =>
          changedList(t, t(`page.clients.fields.${field}`), client?.[field], body[field]),
        ),
      ];
      let answer: Client;
      try {
        answer = await prove(changes, () =>
          client
            ? api<Client>('PATCH', route('clients', client.id), {
                body: { ...body, version: client.version },
              })
            : api<Client>('POST', route('clients'), { body }),
        );
      } catch (thrown) {
        // What is typed stays; the next save is made from the version read now.
        await reload();
        // After a conflict the mark is chosen again, against what the server holds now.
        if (thrown instanceof ApiError && thrown.code === 'version_conflict') {
          setChoice(undefined);
          setAsking(false);
        }
        throw thrown;
      }
      // The form goes as the secret comes: two dialogs never stand over each other.
      onClose();
      if (answer.secret) onSecret(answer.secret);
      await reload();
    });
  };
  return (
    <Drawer
      open
      onOpenChange={() => !save.busy && onClose()}
      title={t(client ? 'page.clients.edit' : 'page.clients.add')}
      labels={{ close: t('common.cancel') }}
    >
      <form
        noValidate
        aria-label={t(client ? 'page.clients.edit' : 'page.clients.add')}
        onSubmit={submit}
        className="flex min-w-0 flex-col gap-4"
      >
        <DialogBody drawer>
          <Field
            label={t('page.clients.name')}
            error={named === 'name' ? t('page.clients.wrong.server') : undefined}
          >
            <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field
            label={t('page.clients.kind')}
            help={t(`page.clients.kindHelp.${kind === 'confidential' ? 'confidential' : 'public'}`)}
          >
            <Select
              // A marked application is public: the mark goes first.
              disabled={own}
              value={kind}
              onValueChange={setKind}
              options={['public', 'confidential'].map((value) => ({
                value,
                label: t(`page.clients.kinds.${value}`),
              }))}
            />
          </Field>
          {client?.kind === 'confidential' && kind === 'public' && (
            <Caution role="alert">{t('page.clients.dropsSecret')}</Caution>
          )}
          {fields.map((field) => (
            <Field
              key={field}
              label={t(`page.clients.fields.${field}`)}
              help={t('page.clients.onePerLine')}
              error={wrong(field)}
            >
              <Textarea
                value={text[field]}
                onChange={(e) => setText({ ...text, [field]: e.target.value })}
              />
            </Field>
          ))}
          <Scopes
            value={scopes}
            onChange={setScopes}
            error={named === 'scopes' ? t('page.clients.wrong.server') : undefined}
          />
          <Checkbox
            label={t('page.clients.direct')}
            checked={direct || own}
            disabled={own}
            onCheckedChange={(on) => setDirect(on === true)}
          />
          {owner && kind === 'public' && (
            <div className="flex min-w-0 flex-col gap-1">
              <Switch
                label={t('page.clients.ownApp.label')}
                checked={own}
                disabled={asking}
                onCheckedChange={(on) => (!on && marked ? setAsking(true) : setOwn(on))}
              />
              <p className="text-small text-text-muted">{t('page.clients.ownApp.help')}</p>
              {asking && (
                <div role="group" aria-label={t('page.clients.ownApp.remove')}>
                  <Caution role="alert">{t('page.clients.ownApp.removeText')}</Caution>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      onClick={() => {
                        setOwn(false);
                        setAsking(false);
                      }}
                    >
                      {t('page.clients.ownApp.remove')}
                    </Button>
                    <Button onClick={() => setAsking(false)}>
                      {t('page.clients.ownApp.keep')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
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
            disabled={!name || local || save.busy}
          >
            {t('page.clients.save')}
          </Button>
        </DialogFoot>
      </form>
    </Drawer>
  );
}
