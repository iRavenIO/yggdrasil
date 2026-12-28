import {
  Button,
  DataTable,
  Dialog,
  Field,
  Input,
  Link,
  PageHeader,
  Select,
  State,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import {
  useInvite,
  useInvites,
  useMembers,
  usePutMember,
  useRest,
  useTransferOwner,
  useWithdraw,
} from '../../api/hooks/heimdall';
import type { Invite, Member } from '../../api/hooks/heimdall';
import { useMember, useSignOut } from '../../auth/useMember';
import { useSetting } from '../../api/hooks/odin';
import { givableRoles, MANAGER } from '../../permissions';
import { PageState } from '../../shell/states';
import { useAsked } from '../../shell/useAsked';
import { Failure, Quiet, When, RowEnd, rowEnds } from './common';
import { FilterSelect } from './FilterSelect';
import { Cancel, DialogBody, DialogFoot } from './DialogForm';
import { KeyChoice, useKeyChoice } from './revoke';
import { TakeAway } from './TakeAway';

const NONE = 'none';
/** The roles this member may give, of those that the installation gives (heimdall.members.roles). */
function useGivable() {
  const roles = givableRoles(useMember().role);
  const given = useSetting('heimdall.members.roles').data?.value;
  return Array.isArray(given) ? roles.filter((role) => given.includes(role)) : roles;
}

const nameOf = (member: Member) => member.user?.display_name || member.user?.email || '';
const idOf = (member: Member) => member.user?.id ?? '';

export default function Members({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const [search, setSearch] = useSearchParams();
  const members = useMembers();
  const tab = search.get('tab') === 'invitations' ? 'invitations' : 'members';
  const roles = useGivable();
  const mayInvite = me.can('heimdall.users.create') || roles.length > 0;
  const mayTransfer = me.can('heimdall.owner.transfer');
  const [inviting, setInviting] = useAsked(mayInvite);
  const transferring = mayTransfer && search.get('transfer') === '1';
  // A name needs every page, and so does the choice of a new owner.
  useRest(members, true);
  const rows = members.data?.pages.flatMap((page) => page.members ?? []) ?? [];
  const names = new Map(rows.map((row) => [idOf(row), nameOf(row)]));

  const set = (name: string, value: string | null) =>
    setSearch(
      (before) => {
        const next = new URLSearchParams(before);
        if (value === null) next.delete(name);
        else next.set(name, value);
        return next;
      },
      { replace: true },
    );

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${rowEnds}`}>
      <PageHeader
        title={title}
        description={t('page.members.text')}
        actions={
          <>
            {mayTransfer && (
              <Button onClick={() => set('transfer', '1')}>{t('page.members.transfer')}</Button>
            )}
            {mayInvite && (
              <Button variant="primary" onClick={() => setInviting(true)}>
                {t('page.members.invite')}
              </Button>
            )}
          </>
        }
      />
      {/* The place has a row of tabs already, so the two lists are one filter, as on the page of keys. */}
      <FilterSelect
        label={t('page.members.tabs')}
        value={tab}
        set={tab === 'invitations'}
        onChange={(id) => set('tab', id === 'members' ? null : id)}
        options={[
          { value: 'members', label: t('page.members.members') },
          { value: 'invitations', label: t('page.members.invitations') },
        ]}
      />
      {tab === 'invitations' ? (
        <Invitations names={names} />
      ) : (
        <PageState
          query={members}
          isEmpty={(data) => !data.pages.some((page) => page.members?.length)}
          empty={{
            title: t('page.members.empty'),
            text: t('page.members.emptyText'),
            action: mayInvite && (
              <Button onClick={() => setInviting(true)}>{t('page.members.invite')}</Button>
            ),
          }}
          shape="table"
          what={t('page.members.notRead')}
        >
          {() => <MemberList rows={rows} names={names} />}
        </PageState>
      )}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      {transferring && <Transfer rows={rows} onClose={() => set('transfer', null)} />}
    </div>
  );
}

function MemberList({ rows, names }: { rows: Member[]; names: Map<string, string> }) {
  const { t } = useTranslation();
  const me = useMember();
  const roles = useGivable();
  const put = usePutMember();
  const [change, setChange] = useState<{ member: Member; role: (typeof roles)[number] }>();
  const [leaving, setLeaving] = useState<Member>();
  // Nobody changes their own role, and the owner's role moves by the transfer only.
  const fixed = (member: Member) => idOf(member) === me.id || member.role === 'owner';

  const columns: ColumnDef<Member>[] = [
    {
      id: 'name',
      header: t('page.members.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) =>
        me.can('heimdall.users.read') ? (
          <Link asChild>
            <RouterLink
              className="font-semibold"
              to={`/users/${encodeURIComponent(idOf(row.original))}`}
            >
              {nameOf(row.original)}
            </RouterLink>
          </Link>
        ) : (
          nameOf(row.original)
        ),
    },
    {
      id: 'address',
      header: t('page.members.address'),
      cut: true,
      cell: ({ row }) => row.original.user?.email,
    },
    {
      id: 'role',
      header: t('page.members.role'),
      cell: ({ row: { original: member } }) =>
        roles.length === 0 || fixed(member) ? (
          t(`common.role.${member.role}`)
        ) : (
          <Select
            aria-label={t('page.members.roleOf', { name: nameOf(member) })}
            value={member.role ?? ''}
            options={roles.map((role) => ({ value: role, label: t(`common.role.${role}`) }))}
            onValueChange={(next) => {
              const role = roles.find((one) => one === next);
              put.reset();
              if (role && role !== member.role) setChange({ member, role });
            }}
          />
        ),
    },
    {
      id: 'addedBy',
      header: t('page.members.addedBy'),
      wideOnly: true,
      cell: ({ row }) => names.get(row.original.added_by ?? '') ?? row.original.added_by,
    },
  ];
  if (roles.length > 0) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      align: 'end',
      onCard: 'end',
      cell: ({ row: { original: member } }) =>
        member.role === 'owner' ? (
          <RowEnd>
            <span className="text-small text-text-muted">{t('page.members.ownerStays')}</span>
          </RowEnd>
        ) : fixed(member) ? null : (
          <RowEnd>
            <Button
              aria-label={t('page.members.removeOf', { name: nameOf(member) })}
              onClick={() => setLeaving(member)}
            >
              {t('page.members.remove')}
            </Button>
          </RowEnd>
        ),
    });
  }

  return (
    <>
      <DataTable
        columns={columns}
        rows={rows}
        rowId={idOf}
        empty={{ title: t('page.members.empty') }}
        labels={{ table: t('page.members.members') }}
      />
      {change && <Lower change={change} put={put} onClose={() => setChange(undefined)} />}
      {leaving && (
        <TakeAway
          person={{
            id: idOf(leaving),
            email: leaving.user?.email ?? '',
            name: nameOf(leaving),
            role: leaving.role ?? '',
          }}
          first="remove"
          onClose={() => setLeaving(undefined)}
        />
      )}
    </>
  );
}

type Change = { member: Member; role: ReturnType<typeof givableRoles>[number] };
const RANK: Record<string, number> = { manager: 0.5, reader: 1, developer: 2, admin: 3, owner: 4 };

function Lower({
  change,
  put,
  onClose,
}: {
  change: Change;
  put: ReturnType<typeof usePutMember>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lowers = (RANK[change.role] ?? 0) < (RANK[change.member.role ?? ''] ?? 0);
  const choice = useKeyChoice(idOf(change.member), change.role === MANAGER);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('page.members.changeTitle')}
      description={t('page.members.changeText', {
        name: nameOf(change.member),
        role: t(`common.role.${change.role}`),
      })}
      labels={{ close: t('common.cancel') }}
      footer={
        <>
          <Cancel onClose={onClose} disabled={put.isPending} />
          <Button
            variant="primary"
            loading={put.isPending}
            // A role is never lowered while the keys cannot be seen.
            disabled={put.isPending || (lowers && !choice.ready)}
            onClick={() => {
              const revoke = lowers ? choice.revoke() : [];
              put.mutate(
                {
                  value: {
                    id: idOf(change.member),
                    role: change.role,
                    // Without the list, Heimdall revokes every key of a new manager.
                    ...((revoke.length || (lowers && change.role === MANAGER)) && {
                      revoke_keys: revoke,
                    }),
                  },
                  changes: [
                    {
                      // A name can be shared; the address is one person's.
                      label: t('page.members.roleOf', {
                        name: t('page.members.person', {
                          name: nameOf(change.member),
                          address: change.member.user?.email ?? idOf(change.member),
                        }),
                      }),
                      value: t(`common.role.${change.role}`),
                    },
                    ...(revoke.length
                      ? [
                          {
                            label: t('page.proof.revokes'),
                            value: choice.keys
                              .filter(({ key }) => revoke.includes(key.id ?? ''))
                              .map(({ key }) => key.name || key.id)
                              .join(', '),
                          },
                        ]
                      : []),
                  ],
                },
                { onSuccess: onClose, onError: choice.moved },
              );
            }}
          >
            {t('page.members.change')}
          </Button>
        </>
      }
    >
      {lowers && <KeyChoice choice={choice} />}
      <Failure error={put.error} />
    </Dialog>
  );
}

function Invitations({ names }: { names: Map<string, string> }) {
  const { t } = useTranslation();
  const me = useMember();
  const invites = useInvites();
  const withdraw = useWithdraw();
  const [ending, setEnding] = useState<Invite>();
  // An invitation with a role is a member's; one without is a user's.
  const may = (invite: Invite) =>
    !invite.used_at && me.can(invite.role ? 'heimdall.members.write' : 'heimdall.users.create');
  const state = (invite: Invite) => {
    if (invite.used_at) return 'used';
    return Date.parse(invite.expires_at ?? '') < Date.now() ? 'expired' : 'open';
  };

  const word = (invite: Invite) => {
    const now = state(invite);
    const says = t(`page.members.states.${now}`);
    if (now === 'expired') return <Quiet>{says}</Quiet>;
    return <State tone={now === 'used' ? 'success' : 'info'}>{says}</State>;
  };

  const columns: ColumnDef<Invite>[] = [
    {
      id: 'address',
      header: t('page.members.address'),
      cut: true,
      cell: ({ row }) => row.original.email,
    },
    {
      id: 'role',
      header: t('page.members.role'),
      cell: ({ row }) =>
        row.original.role ? t(`common.role.${row.original.role}`) : t('page.members.noRole'),
    },
    {
      id: 'state',
      header: t('page.members.state'),
      onCard: 'state',
      cell: ({ row }) => word(row.original),
    },
    {
      id: 'by',
      header: t('page.members.invitedBy'),
      wideOnly: true,
      cell: ({ row }) => names.get(row.original.created_by ?? '') ?? row.original.created_by,
    },
    {
      id: 'expires',
      header: t('page.members.expires'),
      cell: ({ row }) => <When at={row.original.expires_at} />,
    },
  ];
  if (me.can('heimdall.users.create') || me.can('heimdall.members.write')) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      align: 'end',
      onCard: 'end',
      cell: ({ row: { original: invite } }) =>
        may(invite) ? (
          <RowEnd>
            <Button
              aria-label={t('page.members.withdrawOf', { address: invite.email })}
              onClick={() => {
                withdraw.reset();
                setEnding(invite);
              }}
            >
              {t('page.members.withdraw')}
            </Button>
          </RowEnd>
        ) : (
          <RowEnd none />
        ),
    });
  }

  return (
    <PageState
      query={invites}
      isEmpty={(data) => !data.pages.some((page) => page.invites?.length)}
      empty={{ title: t('page.members.noInvites'), text: t('page.members.noInvitesText') }}
      shape="table"
      what={t('page.members.invitesNotRead')}
    >
      {(data) => (
        <>
          <DataTable
            columns={columns}
            rows={data.pages.flatMap((page) => page.invites ?? [])}
            rowId={(invite) => invite.id ?? ''}
            hasMore={invites.hasNextPage}
            onLoadMore={() => void invites.fetchNextPage()}
            empty={{ title: t('page.members.noInvites') }}
            labels={{ table: t('page.members.invitations'), loadMore: t('common.loadMore') }}
          />
          {ending && (
            <Dialog
              open
              onOpenChange={() => setEnding(undefined)}
              title={t('page.members.withdrawTitle')}
              description={t('page.members.withdrawText', { address: ending.email })}
              labels={{ close: t('common.cancel') }}
              footer={
                <>
                  <Cancel onClose={() => setEnding(undefined)} disabled={withdraw.isPending} />
                  <Button
                    variant="danger"
                    loading={withdraw.isPending}
                    onClick={() =>
                      withdraw.mutate(ending.id ?? '', { onSuccess: () => setEnding(undefined) })
                    }
                  >
                    {t('page.members.withdraw')}
                  </Button>
                </>
              }
            >
              <Failure error={withdraw.error} />
            </Dialog>
          )}
        </>
      )}
    </PageState>
  );
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const roles = useGivable();
  const invite = useInvite();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(NONE);
  const field = invite.error instanceof ApiError && detail(invite.error.details, 'field');

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('page.members.invite')}
      labels={{ close: t('common.cancel') }}
    >
      <form
        className="flex min-w-0 flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const given = roles.find((one) => one === role);
          invite.mutate(
            {
              value: { email: email.trim(), ...(given && { role: given }) },
              changes: [
                { label: t('page.members.invite'), value: email.trim() },
                {
                  label: t('page.members.role'),
                  value: t(given ? `common.role.${given}` : 'page.members.noRole'),
                },
              ],
            },
            { onSuccess: onClose },
          );
        }}
      >
        <DialogBody>
          <Field
            label={t('page.members.address')}
            error={field === 'email' ? t('page.members.badAddress') : undefined}
          >
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          {roles.length > 0 && (
            <Field label={t('page.members.role')}>
              <Select
                value={role}
                onValueChange={setRole}
                options={[
                  { value: NONE, label: t('page.members.noRole') },
                  ...roles.map((one) => ({ value: one, label: t(`common.role.${one}`) })),
                ]}
              />
            </Field>
          )}
          <Failure error={invite.error} />
        </DialogBody>
        <DialogFoot onClose={onClose} disabled={invite.isPending}>
          <Button
            type="submit"
            variant="primary"
            loading={invite.isPending}
            disabled={!email.trim()}
          >
            {t('page.members.send')}
          </Button>
        </DialogFoot>
      </form>
    </Dialog>
  );
}

function Transfer({ rows, onClose }: { rows: Member[]; onClose: () => void }) {
  const { t } = useTranslation();
  const me = useMember();
  const signOut = useSignOut();
  const transfer = useTransferOwner();
  const [user, setUser] = useState('');
  const people = rows
    .filter((row) => idOf(row) !== me.id)
    .map((row) => ({
      value: idOf(row),
      label: t('page.members.person', { name: nameOf(row), address: row.user?.email }),
    }));
  const next = people.find((one) => one.value === user)?.label ?? user;

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('page.members.transfer')}
      description={t('page.members.transferText')}
      labels={{ close: t('common.cancel') }}
      footer={
        <>
          <Cancel onClose={onClose} disabled={transfer.isPending} />
          <Button
            variant="danger"
            disabled={!user}
            loading={transfer.isPending}
            onClick={() =>
              transfer.mutate(
                { value: user, changes: [{ label: t('page.members.newOwner'), value: next }] },
                { onSuccess: () => signOut() },
              )
            }
          >
            {t('page.members.transferConfirm')}
          </Button>
        </>
      }
    >
      <Field label={t('page.members.newOwner')}>
        <Select
          value={user}
          onValueChange={setUser}
          labels={{ placeholder: t('common.choose'), empty: t('common.nothing') }}
          options={people}
        />
      </Field>
      <Failure error={transfer.error} />
    </Dialog>
  );
}
