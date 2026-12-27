// Groups and what uses each one.
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  Field,
  Input,
  Link,
  PageHeader,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { api } from '../../api/client';
import { groupKeys, route, useGroups, useReload, useUsers } from '../../api/hooks/accounts';
import type { Group } from '../../api/hooks/accounts';
import { useCeilings, useNames } from '../../api/hooks/huginn';
import { useSharedSpaces } from '../../api/hooks/muninn';
import { useMember } from '../../auth/useMember';
import { Empty, PageState } from '../../shell/states';
import { Caution, Failure, wideName } from './common';
import { DialogBody, DialogFoot } from './DialogForm';
import { useAct } from './useAct';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { named } from '../data/names';

export default function Groups({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const me = useMember();
  const groups = useGroups();
  const [making, setMaking] = useState(false);
  const may = me.can('heimdall.groups.write');
  const add = may ? (
    <Button variant="primary" onClick={() => setMaking(true)}>
      {t('page.groups.add')}
    </Button>
  ) : undefined;
  const addFirst = may && <Button onClick={() => setMaking(true)}>{t('page.groups.add')}</Button>;
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${wideName}`}>
      {!groups.data?.groups.some((one) => one.id === id) && (
        <PageHeader
          title={title}
          description={
            <>
              {t('page.groups.text')} {!may && <span>{t('page.groups.viewOnly')}</span>}
            </>
          }
          actions={id ? undefined : add}
        />
      )}
      <PageState
        query={groups}
        isEmpty={(data) => !id && data.groups.length === 0}
        empty={{
          title: t('page.groups.empty'),
          text: t('page.groups.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.groups.notRead')}
      >
        {(data) => {
          if (!id) return <List groups={data.groups} title={title} />;
          const group = data.groups.find((one) => one.id === id);
          return group ? (
            <One key={group.id} group={group} title={title} />
          ) : (
            <Empty text={t('page.groups.missing')} />
          );
        }}
      </PageState>
      {making && <Make onClose={() => setMaking(false)} />}
    </div>
  );
}

function List({ groups, title }: { groups: Group[]; title: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const columns: ColumnDef<Group>[] = [
    {
      id: 'name',
      header: t('page.groups.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => (
        <Link asChild>
          <RouterLink
            className="font-semibold"
            to={`/groups/${encodeURIComponent(row.original.id)}`}
          >
            <bdi>{row.original.name}</bdi>
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'members',
      header: t('page.groups.members'),
      align: 'end',
      cell: ({ row }) => row.original.members.toLocaleString(i18n.language),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={groups}
      rowId={(one) => one.id}
      onRowOpen={(one) => void navigate(`/groups/${encodeURIComponent(one.id)}`)}
      empty={{ title: t('page.groups.empty') }}
      labels={{ table: title }}
    />
  );
}

function Make({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const reload = useReload(groupKeys);
  const make = useAct();
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name || make.busy) return;
    void make.act(async () => {
      await api<unknown>('POST', route('groups'), { body: { name } });
      await reload();
      onClose();
    });
  };
  return (
    <Dialog
      open
      onOpenChange={() => !make.busy && onClose()}
      title={t('page.groups.add')}
      labels={{ close: t('common.cancel') }}
    >
      <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
        <DialogBody>
          <Field label={t('page.groups.newName')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Failure error={make.error} />
        </DialogBody>
        <DialogFoot onClose={onClose} disabled={make.busy}>
          <Button type="submit" variant="primary" loading={make.busy} disabled={!name || make.busy}>
            {t('page.groups.add')}
          </Button>
        </DialogFoot>
      </form>
    </Dialog>
  );
}

/** What uses the group, as links. It stands in a card and in the question before the group goes. */
function UsedBy({ group }: { group: string }) {
  const { t } = useTranslation();
  const { isOn } = useMember();
  const huginn = isOn('huginn');
  const muninn = isOn('muninn');
  const ceilings = useCeilings(huginn);
  const names = useNames(huginn);
  const limited = (ceilings.data ?? []).filter(
    (one) => one.subject_kind === 'group' && one.subject_id === group,
  );
  const seeing = (names.data ?? []).filter((one) => one.visible_to?.includes(group));
  const shared = useSharedSpaces(muninn);
  const reaching = (shared.data ?? []).filter(
    (one) => (one.read !== 'all_users' && one.read.includes(group)) || one.write.includes(group),
  );
  const all = [...(huginn ? [ceilings, names] : []), ...(muninn ? [shared] : [])];
  const links = [
    ...limited.map((one) => ({
      id: one.id,
      to: '/ceilings',
      says: t('page.groups.ceiling', {
        each: t(`page.ceilings.each.${one.window}`, { defaultValue: one.window }),
      }),
    })),
    ...seeing.map((one) => ({
      id: one.id,
      to: `/names/${encodeURIComponent(one.id)}`,
      says: t('page.groups.modelName', { name: one.name }),
    })),
    ...reaching.map((one) => ({
      id: one.id,
      to: `/shared/${encodeURIComponent(one.id)}`,
      says: t('page.groups.sharedSpace', { name: named(one.name) }),
    })),
  ];
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {all.some((one) => one.isError) && <Caution role="alert">{t('page.groups.unread')}</Caution>}
      {all.some((one) => one.isPending) && <p role="status">{t('common.loading')}</p>}
      {links.length > 0 && (
        <ul className="flex flex-col gap-2">
          {links.map((one) => (
            <li key={one.id} className="wrap-anywhere">
              <Link asChild>
                <RouterLink to={one.to}>{one.says}</RouterLink>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {all.every((one) => one.data) && links.length === 0 && (
        <p className="text-text-muted">
          {t(huginn && muninn ? 'page.groups.unused' : 'page.groups.unusedPart')}
        </p>
      )}
    </div>
  );
}

function One({ group, title }: { group: Group; title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const reload = useReload(groupKeys);
  const rename = useAct();
  const remove = useAct();
  const [name, setName] = useState<string>();
  const [ending, setEnding] = useState(false);
  const members = useUsers({ q: '', status: '', group: group.id, role: '' });
  const may = me.can('heimdall.groups.write');
  // Only Huginn and Muninn use a group.
  const used = me.isOn('huginn') || me.isOn('muninn');
  const path = route('groups', group.id);
  const people = members.data?.pages.flatMap((page) => page.users) ?? [];
  return (
    <section aria-label={group.name} className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/groups', label: title }}
        id={group.id}
        name={group.name}
        line={t('page.groups.count', { count: group.members })}
      />
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <Card title={t('page.groups.members')}>
          {members.data && people.length === 0 && (
            <p className="text-text-muted">{t('page.groups.noMembers')}</p>
          )}
          {people.length > 0 && (
            <ul className="flex flex-col gap-2">
              {people.map((user) => (
                <li key={user.id}>
                  <Link asChild>
                    <RouterLink to={`/users/${encodeURIComponent(user.id)}`}>
                      <bdi className="break-all">{user.display_name || user.email}</bdi>
                    </RouterLink>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {members.hasNextPage && (
            <div>
              <Button onClick={() => void members.fetchNextPage()}>{t('common.loadMore')}</Button>
            </div>
          )}
        </Card>
        {used && (
          <Card title={t('page.groups.usedBy')}>
            <UsedBy group={group.id} />
          </Card>
        )}
      </div>
      {may && (
        <Card>
          <div data-keeps className="flex min-w-0 flex-wrap items-end gap-2">
            <Field label={t('page.groups.name')}>
              <Input value={name ?? group.name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button
              disabled={!name || name === group.name || rename.busy}
              onClick={() =>
                void rename.act(async () => {
                  await api<unknown>('PATCH', path, { body: { name } });
                  await reload();
                  setName(undefined);
                })
              }
            >
              {t('page.groups.rename')}
            </Button>
          </div>
          <Failure error={rename.error} />
        </Card>
      )}
      {may && (
        <Card
          title={t('page.groups.delete')}
          description={t('page.groups.deleteText')}
          actions={
            <Button variant="danger" onClick={() => setEnding(true)}>
              {t('page.groups.delete')}
            </Button>
          }
        />
      )}
      {ending && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setEnding(false)}
          title={t('page.groups.delete')}
          description={
            <>
              {t('page.groups.deleteText')}
              {used && (
                <>
                  <span className="mt-3 block font-semibold text-text">
                    {t('page.groups.usedBy')}
                  </span>
                  <UsedBy group={group.id} />
                </>
              )}
              <Failure error={remove.error} />
            </>
          }
          name={group.name}
          onConfirm={() =>
            remove.act(async () => {
              await api<unknown>('DELETE', path);
              await reload();
              void navigate('/groups');
            })
          }
          labels={{
            prompt: (one) => t('common.typeToConfirm', { name: one }),
            confirm: t('page.groups.delete'),
            cancel: t('common.cancel'),
            close: t('common.cancel'),
          }}
        />
      )}
    </section>
  );
}
