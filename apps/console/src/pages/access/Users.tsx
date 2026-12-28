// Users and one user. Every text of a user is shown as text only,
// isolated in its direction; nothing of it is loaded.
import {
  Button,
  buttonClass,
  Card,
  Checkbox,
  DataTable,
  Dialog,
  Field,
  Input,
  KeyValueInput,
  Link,
  PageHeader,
  State,
  Switch,
  Tabs,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';

import { api, ApiError } from '../../api/client';
import { detail, errorLabels, shown } from '../../api/errors';
import {
  route,
  userKeys,
  useDescribed,
  useGroups,
  useReload,
  useSessions,
  useUser,
  useUserKeys,
  useUsers,
} from '../../api/hooks/accounts';
import type { Group, User, UserListed } from '../../api/hooks/accounts';
import { useMember } from '../../auth/useMember';
import { changedList, changedValues } from '../../auth/changes';
import { useProof } from '../../auth/useProof';
import { ATTRIBUTE, MANAGER } from '../../permissions';
import { PageState, useCause } from '../../shell/states';
import {
  Caution,
  Facts,
  Failure,
  KeyState,
  Quiet,
  When,
  keyOver,
  wideName,
  RowEnd,
  rowEnds,
} from './common';
import { Cancel, DialogBody, DialogFoot } from './DialogForm';
import { FilterSelect } from './FilterSelect';
import { useAct } from './useAct';
import { useKeyCalls } from './keyCalls';
import { TakeAway, useWays } from './TakeAway';
import type { Way } from './TakeAway';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useAsked } from '../../shell/useAsked';

const ANY = 'any';
const STATUSES = ['active', 'suspended', 'deleted'];
const ROLES = ['owner', 'admin', 'developer', 'reader', 'manager'];

const Text = ({ children }: { children: string }) => <bdi className="break-all">{children}</bdi>;

/** How an account stands: a sign and a word. */
function Status({ status }: { status: string }) {
  const { t } = useTranslation();
  // A status of a newer server is shown by its own name.
  const word = STATUSES.includes(status) ? t(`page.users.statuses.${status}`) : status;
  if (status === 'active') return <State tone="success">{word}</State>;
  return status === 'deleted' ? <Quiet>{word}</Quiet> : <State tone="warning">{word}</State>;
}

export default function Users({ title }: { title: string }) {
  const { id } = useParams();
  return id ? <One id={id} title={title} /> : <List title={title} />;
}

const called = (ids: string[], groups: Group[] = []) =>
  ids.map((id) => groups.find((one) => one.id === id)?.name ?? id).join(', ');

function GroupNames({ ids }: { ids: string[] }) {
  const groups = useGroups();
  return <Text>{called(ids, groups.data?.groups)}</Text>;
}

const columnsOf = (t: TFunction): ColumnDef<UserListed>[] => [
  {
    id: 'name',
    header: t('page.users.name'),
    cut: true,
    onCard: 'title',
    cell: ({ row: { original: user } }) => (
      <Link asChild>
        <RouterLink className="font-semibold" to={`/users/${encodeURIComponent(user.id)}`}>
          <Text>{user.display_name || user.id}</Text>
        </RouterLink>
      </Link>
    ),
  },
  {
    id: 'address',
    header: t('page.users.address'),
    cut: true,
    onCard: 'plain',
    cell: ({ row }) => <Text>{row.original.email}</Text>,
  },
  {
    id: 'role',
    header: t('page.users.role'),
    onCard: 'end',
    cell: ({ row }) =>
      row.original.role ? (
        t(`common.role.${row.original.role}`)
      ) : (
        <span className="text-text-3">{t('common.none')}</span>
      ),
  },
  {
    id: 'groups',
    header: t('page.users.groups'),
    cut: true,
    wideOnly: 'wide',
    cell: ({ row }) =>
      row.original.groups.length > 0 ? (
        <GroupNames ids={row.original.groups} />
      ) : (
        <span className="text-text-3">{t('common.none')}</span>
      ),
  },
  {
    id: 'signin',
    header: t('page.users.lastSignin'),
    cell: ({ row }) => <When at={row.original.last_signin_at} />,
  },
  {
    id: 'made',
    header: t('page.users.made'),
    wideOnly: 'wide',
    cell: ({ row }) => <When at={row.original.created_at} />,
  },
  {
    id: 'status',
    header: t('page.users.status'),
    onCard: 'state',
    cell: ({ row }) => <Status status={row.original.status} />,
  },
];

function List({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const groups = useGroups();
  const [making, setMaking] = useAsked(me.can('heimdall.users.create'));
  // The searched text is often an address or a name. It stays in this page's memory: not in the
  // address, which a browser keeps in its history and a person passes on.
  const [q, setQ] = useState('');
  const [typed, setTyped] = useState('');
  const filter = {
    q,
    status: search.get('status') ?? '',
    group: search.get('group') ?? '',
    role: search.get('role') ?? '',
  };
  const users = useUsers(filter);
  const names = new Map(groups.data?.groups.map((one) => [one.id, one.name]));
  // Made once: a new column would remount every cell, and whoever stands on a link would lose it.
  const columns = useMemo(() => columnsOf(t), [t]);
  const set = (name: string, value: string) =>
    setSearch(
      (before) => {
        const next = new URLSearchParams(before);
        if (value === ANY) next.delete(name);
        else next.set(name, value);
        return next;
      },
      { replace: true },
    );
  const pick = (name: 'status' | 'group' | 'role', options: [string, string][]) => (
    <FilterSelect
      label={t(`page.users.filter.${name}`)}
      value={filter[name] || ANY}
      set={filter[name] !== ''}
      onChange={(value) => set(name, value)}
      options={[
        [ANY, t(`page.users.any${name[0]!.toUpperCase()}${name.slice(1)}`)] as const,
        ...options,
      ].map(([value, label]) => ({ value, label }))}
    />
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQ(typed);
  };
  const cause = useCause();
  const mayMake = me.can('heimdall.users.create');
  const filtered = Object.values(filter).some(Boolean);
  const rows = users.data?.pages.flatMap((page) => page.users) ?? [];
  const make = mayMake ? (
    <Button variant="primary" onClick={() => setMaking(true)}>
      {t('page.users.add')}
    </Button>
  ) : undefined;
  const makeFirst = mayMake && (
    <Button onClick={() => setMaking(true)}>{t('page.users.add')}</Button>
  );
  const all = (
    <Button
      onClick={() => {
        setQ('');
        setTyped('');
        setSearch({}, { replace: true });
      }}
    >
      {t('page.users.showAll')}
    </Button>
  );
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${wideName}`}>
      <PageHeader
        title={title}
        description={
          <>
            {t('page.users.text')} {!mayMake && <span>{t('page.users.viewOnly')}</span>}
          </>
        }
        // Where there is none, the page itself has the button.
        actions={make}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <form role="search" onSubmit={submit} className="flex w-full min-w-0 gap-2 md:w-auto">
          <div className="min-w-0 grow md:w-(--width-cell)">
            <Input
              type="search"
              aria-label={t('page.users.search')}
              placeholder={t('page.users.searchHint')}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          <Button type="submit">{t('page.users.find')}</Button>
        </form>
        {pick(
          'status',
          STATUSES.map((one) => [one, t(`page.users.statuses.${one}`)]),
        )}
        {pick('group', [...names])}
        {pick(
          'role',
          ROLES.map((one) => [one, t(`common.role.${one}`)]),
        )}
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowId={(one) => one.id}
        onRowOpen={(one) => void navigate(`/users/${encodeURIComponent(one.id)}`)}
        loading={users.isPending}
        {...(users.error && { error: cause(shown(i18n, users.error), users.error) })}
        onRetry={() => void users.refetch()}
        hasMore={users.hasNextPage}
        onLoadMore={() => void users.fetchNextPage()}
        empty={
          filtered
            ? { title: t('page.users.noneFound'), text: t('page.users.noneFoundText'), action: all }
            : { title: t('page.users.empty'), text: t('page.users.emptyText'), action: makeFirst }
        }
        labels={{
          table: title,
          loading: t('common.loading'),
          loadMore: t('common.loadMore'),
          error: {
            ...errorLabels(t),
            title: t('page.users.notRead'),
            kept: t('common.kept'),
          },
        }}
      />
      {making && (
        <Make
          groups={groups.data?.groups ?? []}
          onClose={() => setMaking(false)}
          onMade={(user) => void navigate(`/users/${encodeURIComponent(user)}`)}
        />
      )}
    </div>
  );
}

function Groups({
  all,
  value,
  onChange,
  disabled,
}: {
  all: Group[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  if (all.length === 0) return null;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" disabled={disabled}>
      <legend className="font-semibold">{t('page.users.groups')}</legend>
      {all.map((group) => (
        <Checkbox
          key={group.id}
          label={group.name}
          disabled={disabled ?? false}
          checked={value.includes(group.id)}
          onCheckedChange={(on) =>
            onChange(on === true ? [...value, group.id] : value.filter((one) => one !== group.id))
          }
        />
      ))}
    </fieldset>
  );
}

function Make({
  groups,
  onClose,
  onMade,
}: {
  groups: Group[];
  onClose: () => void;
  onMade: (user: string) => void;
}) {
  const { t } = useTranslation();
  const prove = useProof();
  const reload = useReload(userKeys);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [verified, setVerified] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  // Read once, when it is sent: a password is not held in the state of the page.
  const password = useRef<HTMLInputElement>(null);
  const { busy, error, act } = useAct();
  const field = error instanceof ApiError ? detail(error.details, 'field') : '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const secret = password.current?.value ?? '';
      const changes = [
        { label: t('page.users.add'), value: email },
        { label: t('page.users.name'), value: name },
        {
          label: t('page.users.verified'),
          value: t(verified ? 'page.rules.yes' : 'page.rules.no'),
        },
        ...(secret ? [{ label: t('page.users.password'), value: t('page.proof.secret') }] : []),
        ...(chosen.length
          ? [{ label: t('page.users.groups'), value: called(chosen, groups) }]
          : []),
      ];
      const made = await prove(changes, () =>
        api<User>('POST', route('users'), {
          body: {
            email,
            display_name: name,
            email_verified: verified,
            ...(secret && { password: secret }),
            ...(chosen.length && { groups: chosen }),
          },
        }),
      );
      if (password.current) password.current.value = '';
      await reload();
      onClose();
      onMade(made.id);
    });
  };
  const problem = (one: string) => (field === one ? t('page.users.invalid') : undefined);
  return (
    <Dialog
      open
      onOpenChange={() => onClose()}
      title={t('page.users.add')}
      labels={{ close: t('common.cancel') }}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <DialogBody>
          <Field label={t('page.users.address')} error={problem('email')}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={t('page.users.name')} error={problem('display_name')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field
            label={t('page.users.password')}
            help={t('page.users.passwordHelp')}
            error={problem('password')}
          >
            <Input ref={password} type="password" autoComplete="new-password" />
          </Field>
          <Checkbox
            label={t('page.users.verified')}
            checked={verified}
            onCheckedChange={(on) => setVerified(on === true)}
          />
          <Groups all={groups} value={chosen} onChange={setChosen} />
          <Failure error={error} />
        </DialogBody>
        <DialogFoot onClose={onClose} disabled={busy}>
          <Button type="submit" variant="primary" loading={busy} disabled={!email || !name || busy}>
            {t('page.users.make')}
          </Button>
        </DialogFoot>
      </form>
    </Dialog>
  );
}

function One({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const user = useUser(id);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!user.data && (
        <PageHeader
          title={title}
          breadcrumbs={
            <Link asChild>
              <RouterLink to="/users" className="self-start">
                {t('page.users.all')}
              </RouterLink>
            </Link>
          }
        />
      )}
      <PageState
        query={user}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.users.notRead')}
      >
        {(data) => <Detail user={data} title={title} />}
      </PageState>
    </div>
  );
}

function Detail({ user, title }: { user: User; title: string }) {
  const { t } = useTranslation();
  const prove = useProof();
  const me = useMember();
  // What this user did elsewhere, where that product is on.
  const id = encodeURIComponent(user.id);
  const more = (
    [
      ['usage', `/usage?user=${id}`, 'huginn'],
      ['traces', `/traces?user=${id}`, 'saga'],
      ['space', `/spaces/${id}`, 'muninn'],
    ] as const
  ).filter(([, , product]) => me.isOn(product));
  const navigate = useNavigate();
  const reload = useReload(userKeys);
  const status = useAct();
  const [leaving, setLeaving] = useState<Way>();
  const self = user.id === me.id;
  const owner = user.role === 'owner';
  const gone = user.status === 'deleted';
  // Heimdall refuses these for the owner and for oneself (heimdall internal/members/users.go).
  const mayStatus = mayWrite(me, user) && !self && !owner && !gone;
  const activate = () =>
    status.act(async () => {
      try {
        await prove([{ label: t('page.users.activate'), value: user.email }], () =>
          api<unknown>('PATCH', route('users', user.id), {
            body: { version: user.version, status: 'active' },
          }),
        );
      } finally {
        await reload();
      }
    });
  const name = user.display_name || user.email;
  const person = { id: user.id, email: user.email, name: name || user.id, role: user.role };
  const ways = useWays(person, user.status);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/users', label: title }}
        id={user.id}
        name={name || user.id}
        line={<Status status={user.status} />}
        actions={
          <>
            {mayStatus && user.status === 'suspended' && (
              <Button loading={status.busy} onClick={() => void activate()}>
                {t('page.users.activate')}
              </Button>
            )}
            {ways.length > 0 && (
              <Button
                variant="danger"
                onClick={() => setLeaving(ways.includes('suspend') ? 'suspend' : ways[0])}
              >
                {t('page.takeAway.action')}
              </Button>
            )}
          </>
        }
      />
      <Failure error={status.error} />
      <Card title={t('page.users.about')} description={owner && !self && t('page.users.isOwner')}>
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
          <Facts
            single
            of={[
              [t('page.users.address'), <Text key="address">{user.email}</Text>],
              [
                t('page.users.role'),
                user.role ? t(`common.role.${user.role}`) : t('page.members.noRole'),
              ],
            ]}
          />
          <Ways user={user} />
          {more.length > 0 && (
            <div className="flex min-w-0 flex-col items-start gap-2">
              <h3 className="text-small text-text-muted">{t('page.users.more')}</h3>
              <div className="flex flex-wrap gap-2">
                {more.map(([word, to]) => (
                  <RouterLink key={word} className={buttonClass()} to={to}>
                    {t(`page.users.${word}`)}
                  </RouterLink>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>
      <Tabs
        labels={{ list: t('page.users.tabs') }}
        tabs={[
          {
            id: 'profile',
            label: t('page.users.profile'),
            content: <Profile key={user.id} user={user} />,
          },
          { id: 'sessions', label: t('page.users.sessions'), content: <Sessions user={user} /> },
          { id: 'keys', label: t('page.users.keys'), content: <Keys user={user} /> },
        ]}
      />
      {leaving && (
        <TakeAway
          person={person}
          first={leaving}
          onClose={() => setLeaving(undefined)}
          onGone={() => void navigate('/users')}
        />
      )}
    </div>
  );
}

/** How the account can sign in, and in words when it has no way of its own. */
function Ways({ user }: { user: User }) {
  const { t } = useTranslation();
  const { password, passkeys, providers, totp } = user.sign_in;
  const none = !password && passkeys === 0 && providers.length === 0;
  return (
    <section aria-label={t('page.users.ways')} className="flex min-w-0 flex-col gap-1">
      <h3 className="text-small text-text-muted">{t('page.users.ways')}</h3>
      {none ? (
        <>
          <Caution role="alert">{t('page.users.noWay')}</Caution>
          <p>
            {t('page.users.noWayDo')}{' '}
            <Link asChild>
              <RouterLink to="/signin">{t('page.users.signinPage')}</RouterLink>
            </Link>
          </p>
        </>
      ) : (
        <ul>
          {password && <li>{t('page.users.way.password')}</li>}
          {passkeys > 0 && <li>{t('page.users.way.passkeys', { count: passkeys })}</li>}
          {providers.map((name) => (
            <li key={name}>
              {t('page.users.way.provider')} <Text>{name}</Text>
            </li>
          ))}
        </ul>
      )}
      <p className="text-text-muted">{t(totp ? 'page.users.way.totp' : 'page.users.way.noTotp')}</p>
    </section>
  );
}

/** A manager writes the people without a role only. */
const mayWrite = (me: ReturnType<typeof useMember>, user: User) =>
  me.can('heimdall.users.write') && (me.role !== MANAGER || !user.role);

type Described = { name: string; label: string; type: 'boolean' | 'text' | 'number' };

/** One attribute that the deployment gave a label. */
function Attribute({
  of: { label, type },
  value,
  disabled,
  onChange,
}: {
  of: Described;
  value: unknown;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  if (type === 'boolean')
    return (
      <Switch
        label={label}
        checked={value === true}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    );
  return (
    <Field label={label}>
      <Input
        dir="auto"
        type={type}
        value={value === undefined || value === null ? '' : String(value)}
        disabled={disabled}
        onChange={(e) =>
          onChange(
            type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value,
          )
        }
      />
    </Field>
  );
}

/** The attributes as typed, keeping the kind of a value that was not changed. */
function attributesOf(before: Record<string, unknown>, typed: { key: string; value: string }[]) {
  return Object.fromEntries(
    typed.map(({ key, value }) => {
      const old = Object.hasOwn(before, key) ? before[key] : undefined;
      return [key, old !== undefined && String(old) === value ? old : value];
    }),
  );
}

function Profile({ user }: { user: User }) {
  const { t } = useTranslation();
  const prove = useProof();
  const me = useMember();
  const reload = useReload(userKeys);
  const groups = useGroups();
  const save = useAct();
  // Undefined is "as the server has it": what is typed outlives a read and a conflict.
  const [name, setName] = useState<string>();
  const [attributes, setAttributes] = useState<{ key: string; value: string }[]>();
  const [chosen, setChosen] = useState<string[]>();
  // What was changed of the attributes that have a field of their own.
  const [marked, setMarked] = useState<Record<string, unknown>>({});
  const gone = user.status === 'deleted';
  const may = mayWrite(me, user) && !gone;
  const before = user.attributes ?? {};
  const words = useDescribed().data?.attributes ?? [];
  // Of a manager, one attribute may be the only thing that they write. It has a field, with words or without.
  const single = me.rights
    .filter((right) => right.startsWith(`${ATTRIBUTE}:`))
    .map((right) => right.slice(ATTRIBUTE.length + 1));
  const mayOne = (attribute: string) =>
    may || (!gone && user.role !== 'owner' && single.includes(attribute));
  const fields: Described[] = [
    ...words,
    ...single
      .filter((attribute) => !words.some((one) => one.name === attribute))
      .map((attribute) => ({
        name: attribute,
        label: attribute,
        type: typeof before[attribute] === 'boolean' ? ('boolean' as const) : ('text' as const),
      })),
  ];
  const others = Object.fromEntries(
    Object.entries(before).filter(([key]) => !fields.some((one) => one.name === key)),
  );
  const ownFields = Object.fromEntries(
    Object.entries({ ...before, ...marked }).filter(([key]) =>
      fields.some((one) => one.name === key),
    ),
  );
  const conflict = save.error instanceof ApiError && save.error.code === 'version_conflict';
  const send = () =>
    void save.act(async () => {
      const given = (attributes || Object.keys(marked).length > 0) && {
        attributes: {
          ...(attributes ? attributesOf(before, attributes) : others),
          ...ownFields,
        },
      };
      const changes = [
        { label: t('page.users.address'), value: user.email },
        ...(name === undefined ? [] : [{ label: t('page.users.name'), value: name }]),
        ...(given ? changedValues(t, t('page.users.attributes'), before, given.attributes) : []),
        ...(chosen
          ? changedList(
              t,
              t('page.users.groups'),
              user.groups.map((one) => called([one], groups.data?.groups)),
              chosen.map((one) => called([one], groups.data?.groups)),
            )
          : []),
      ];
      try {
        await prove(changes, () =>
          api<unknown>('PATCH', route('users', user.id), {
            body: {
              version: user.version,
              ...(name !== undefined && { display_name: name }),
              ...given,
              ...(chosen && { groups: chosen }),
            },
          }),
        );
      } catch (thrown) {
        await reload();
        throw thrown;
      }
      await reload();
      setName(undefined);
      setAttributes(undefined);
      setMarked({});
      setChosen(undefined);
    });
  const changed =
    name !== undefined || Boolean(attributes) || Boolean(chosen) || Object.keys(marked).length > 0;
  return (
    <Card>
      <div data-keeps className="contents">
        {!may && !fields.some((one) => mayOne(one.name)) && (
          <p className="text-text-muted">{t('page.users.viewOnly')}</p>
        )}
        <Field label={t('page.users.name')}>
          <Input
            dir="auto"
            value={name ?? user.display_name}
            disabled={!may}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {fields.map((one) => (
          <Attribute
            key={one.name}
            of={one}
            value={one.name in marked ? marked[one.name] : before[one.name]}
            disabled={!mayOne(one.name)}
            onChange={(value) => setMarked({ ...marked, [one.name]: value })}
          />
        ))}
        <div className="max-w-(--width-read)">
          <KeyValueInput
            label={t('page.users.attributes')}
            defaultValue={Object.entries(others).map(([key, value]) => ({
              key,
              value: String(value),
            }))}
            disabled={!may}
            onValueChange={setAttributes}
            labels={{
              key: t('page.users.attribute'),
              value: t('page.settings.value'),
              add: t('page.settings.add'),
              remove: t('common.remove'),
              duplicate: t('page.settings.duplicate'),
              empty: t('common.none'),
            }}
          />
        </div>
        <Groups
          all={groups.data?.groups ?? []}
          value={chosen ?? user.groups}
          onChange={setChosen}
          disabled={!may}
        />
        {conflict ? (
          <Caution role="alert">{t('page.settings.conflict')}</Caution>
        ) : (
          <Failure error={save.error} />
        )}
        {(may || fields.some((one) => mayOne(one.name))) && (
          <div className="flex justify-end">
            <Button
              // The main action of the page only when there is something to save.
              variant={changed ? 'primary' : 'secondary'}
              loading={save.busy}
              disabled={!changed || save.busy}
              onClick={send}
            >
              {t('page.users.save')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function Sessions({ user }: { user: User }) {
  const { t } = useTranslation();
  const me = useMember();
  const sessions = useSessions(user.id);
  const reload = useReload(userKeys);
  const end = useAct();
  type Session = NonNullable<typeof sessions.data>['sessions'][number];
  const columns: ColumnDef<Session>[] = [
    {
      id: 'application',
      header: t('page.users.application'),
      cut: true,
      cell: ({ row }) => <Text>{row.original.client.name || row.original.client.id}</Text>,
    },
    {
      id: 'device',
      header: t('page.users.device'),
      cut: true,
      cell: ({ row }) => <Text>{row.original.ua}</Text>,
    },
    {
      id: 'seen',
      header: t('page.users.lastSeen'),
      cell: ({ row }) => <When at={row.original.last_seen_at} />,
    },
  ];
  return (
    <PageState
      query={sessions}
      isEmpty={(data) => data.sessions.length === 0}
      empty={{ title: t('page.users.noSessions'), text: t('page.users.noSessionsText') }}
      shape="table"
    >
      {(data) => (
        <div className="flex min-w-0 flex-col items-stretch gap-3">
          <DataTable
            columns={columns}
            rows={data.sessions}
            rowId={(one) => one.id}
            empty={{ title: t('page.users.noSessions') }}
            labels={{ table: t('page.users.sessions') }}
          />
          <Failure error={end.error} />
          {mayWrite(me, user) && (
            <div>
              <Button
                loading={end.busy}
                onClick={() =>
                  void end.act(async () => {
                    await api<unknown>('DELETE', route('users', user.id, 'sessions'));
                    await reload();
                  })
                }
              >
                {t('page.users.endSessions')}
              </Button>
            </div>
          )}
        </div>
      )}
    </PageState>
  );
}

function Keys({ user }: { user: User }) {
  const { t } = useTranslation();
  const me = useMember();
  const keys = useUserKeys(user.id);
  const reload = useReload(userKeys);
  const revoke = useAct();
  const calls = useKeyCalls();
  const [asked, setAsked] = useState<{ id: string; name: string }>();
  type Row = NonNullable<typeof keys.data>['keys'][number];
  const columns: ColumnDef<Row>[] = [
    {
      id: 'name',
      header: t('page.keys.name'),
      cut: true,
      cell: ({ row: { original: key } }) =>
        key.id && me.can('heimdall.keys.read') ? (
          <Link asChild>
            <RouterLink
              className={keyOver(key) ? 'text-text-muted' : 'font-semibold'}
              to={`/keys/${encodeURIComponent(key.id)}?owner=user`}
            >
              {key.name}
            </RouterLink>
          </Link>
        ) : (
          <Text>{key.name ?? ''}</Text>
        ),
    },
    {
      id: 'hint',
      header: t('page.keys.hint'),
      onCard: 'plain',
      cell: ({ row }) => <code className="font-mono text-code">{row.original.hint}</code>,
    },
    {
      id: 'state',
      header: t('page.keys.state'),
      onCard: 'state',
      cell: ({ row }) => <KeyState of={row.original} />,
    },
  ];
  if (mayWrite(me, user)) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      align: 'end',
      onCard: 'end',
      cell: ({ row: { original: key } }) =>
        key.revoked_at ? (
          <RowEnd none>
            <span className="text-text-3">{t('common.dash')}</span>
          </RowEnd>
        ) : (
          <RowEnd>
            <Button
              disabled={revoke.busy}
              aria-label={t('page.users.revokeOf', { name: key.name })}
              onClick={() => setAsked({ id: key.id ?? '', name: key.name ?? '' })}
            >
              {t('page.users.revoke')}
            </Button>
          </RowEnd>
        ),
    });
  }
  return (
    <PageState
      query={keys}
      isEmpty={(data) => data.keys.length === 0}
      empty={{ text: t('page.users.noKeys') }}
      shape="table"
    >
      {(data) => (
        <div className={`flex min-w-0 flex-col gap-3 ${rowEnds}`}>
          <Failure error={revoke.error} />
          <DataTable
            columns={columns}
            rows={data.keys}
            rowId={(key) => key.id ?? ''}
            empty={{ title: t('page.users.noKeys') }}
            labels={{ table: t('page.users.keys') }}
          />
          {asked && (
            <Dialog
              open
              onOpenChange={() => setAsked(undefined)}
              title={t('page.takeAway.revokeTitle', { name: asked.name })}
              description={
                calls
                  ? t('page.takeAway.revokeText', { name: asked.name, calls: calls(asked.id) })
                  : t('page.takeAway.revokeTextPlain', { name: asked.name })
              }
              labels={{ close: t('common.cancel') }}
              footer={
                <>
                  <Cancel onClose={() => setAsked(undefined)} disabled={revoke.busy} />
                  <Button
                    variant="danger"
                    loading={revoke.busy}
                    onClick={() =>
                      void revoke.act(async () => {
                        await api<unknown>('DELETE', route('users', user.id, 'keys', asked.id));
                        await reload();
                        setAsked(undefined);
                      })
                    }
                  >
                    {t('page.takeAway.revoke')}
                  </Button>
                </>
              }
            />
          )}
        </div>
      )}
    </PageState>
  );
}
