// Shared spaces: the list, making, changing and removing one, and the files of one.
import { Banner, Button, Card, ConfirmDialog, DataTable, PageHeader, State } from '@iraven/odin-ui';
import { useCallback, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { api } from '../../api/client';
import {
  sharedKeys,
  sharedRoute,
  useNumbers,
  useSharedSpace,
  useSharedSpaces,
} from '../../api/hooks/muninn';
import type { SharedSpace } from '../../api/hooks/muninn';
import { useMember } from '../../auth/useMember';
import { useReload } from '../../api/hooks/accounts';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Empty, Missing, PageSkeleton } from '../../shell/states';
import { useNameOf } from '../../shell/useNameOf';
import { useAct } from '../access/useAct';
import { Moment } from '../platform/Moment';
import { Ending } from './Ending';
import { Files } from './Files';
import { readList, root } from './lists';
import { useShelf } from './look';
import { named } from './names';
import { Numbers } from './Numbers';
import { SharedForm } from './SharedForm';
import { codeOf, Refused, useWhy } from './why';

const manage = 'muninn.shared.manage';

/** The groups of a side of the rule, by name, or every user. */
function useWho() {
  const { t } = useTranslation();
  return (side: SharedSpace['read'], said: (id: string) => string) => {
    if (side === 'all_users') return t('page.shared.allUsers');
    if (side.length === 0) return t('page.shared.nobody');
    return side.map((id) => named(said(id), 60)).join(', ');
  };
}

const groupsOf = (space: SharedSpace) => [
  ...(space.read === 'all_users' ? [] : space.read),
  ...space.write,
];

export default function Shared({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  if (id === undefined) return <List title={title} />;
  if (!/^spc_[0-9A-Za-z]+$/.test(id))
    return <Missing back="/shared" title={title} text={t('page.shared.missing')} />;
  return <One key={id} id={id} title={title} />;
}

function List({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const query = useSharedSpaces();
  const nameOf = useNameOf(query.data?.flatMap(groupsOf) ?? []);
  const who = useWho();
  const [making, setMaking] = useState(false);
  const make = (variant: 'primary' | 'secondary') =>
    me.can(manage) && (
      <Button variant={variant} onClick={() => setMaking(true)}>
        {t('page.shared.make')}
      </Button>
    );
  const first = make('secondary');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.shared.text')} actions={make('primary')} />
      {(query.data || !query.error) && (
        <DataTable
          rows={query.data ?? []}
          rowId={(row) => row.id}
          loading={query.isPending}
          empty={{
            title: t('page.shared.empty'),
            text: t('page.shared.emptyText'),
            ...(first && { action: first }),
          }}
          labels={{ table: title, loading: t('common.loading') }}
          columns={[
            {
              id: 'name',
              header: t('page.shared.name'),
              cell: ({ row }) => (
                <span className="flex min-w-0 flex-col items-start gap-1">
                  <Link
                    className="font-medium text-link underline-offset-2 hover:underline focus-visible:underline wrap-anywhere"
                    to={`/shared/${encodeURIComponent(row.original.id)}`}
                  >
                    <bdi>{named(row.original.name)}</bdi>
                  </Link>
                  {row.original.state !== 'ready' && (
                    <>
                      <State tone="warning">{t('page.shared.makingWord')}</State>
                      <span className="text-small text-text-muted">{t('page.shared.making')}</span>
                    </>
                  )}
                </span>
              ),
            },
            {
              id: 'read',
              header: t('page.shared.read'),
              cell: ({ row }) => <bdi>{who(row.original.read, nameOf.said)}</bdi>,
              cut: true,
            },
            {
              id: 'write',
              header: t('page.shared.write'),
              cell: ({ row }) => <bdi>{who(row.original.write, nameOf.said)}</bdi>,
              cut: true,
            },
            {
              id: 'at',
              header: t('page.shared.changed'),
              lesser: true,
              cell: ({ row }) => <Moment at={row.original.updated_at} />,
            },
          ]}
        />
      )}
      <Refused
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
      {making && (
        <SharedForm
          onClose={() => setMaking(false)}
          onSaved={(made) => void navigate(`/shared/${encodeURIComponent(made.id)}`)}
        />
      )}
    </div>
  );
}

function One({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const why = useWhy();
  const navigate = useNavigate();
  const reload = useReload(sharedKeys);
  const query = useSharedSpace(id, true);
  const space = query.data;
  const ready = space?.state === 'ready';
  const numbers = useNumbers(id, ready);
  const nameOf = useNameOf(space ? groupsOf(space) : []);
  const who = useWho();
  const remove = useAct();
  const [open, setOpen] = useState<'change' | 'remove'>();
  const [lost, setLost] = useState<unknown>();
  const onLost = useCallback((error: unknown) => setLost(error), []);
  const shelf = useShelf(onLost);
  // A look at a shared space is not recorded, so its first list needs no press.
  useLayoutEffect(() => {
    if (ready) readList(shelf.lists, id, 0, root);
  }, [ready, id]);

  if (query.isPending) return <PageSkeleton />;
  if (codeOf(query.error) === 'space_not_found')
    return <Missing back="/shared" title={title} text={t('page.shared.missing')} />;
  if (!space) {
    return (
      <div className="flex min-w-0 flex-col gap-6">
        <PageHeader title={title} />
        <Refused
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </div>
    );
  }
  const again = (
    <Button
      loading={query.isFetching}
      onClick={() => {
        setLost(undefined);
        void query.refetch();
        if (ready) readList(shelf.lists, id, 0, root);
      }}
    >
      {t('page.data.files.again')}
    </Button>
  );
  const end = me.can(manage) && (
    <Ending text={t('page.shared.removeText')}>
      <Button variant="danger" onClick={() => setOpen('remove')}>
        {t('page.shared.remove')}
      </Button>
    </Ending>
  );
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <ObjectHeader
        list={{ to: '/shared', label: title }}
        id={id}
        name={named(space.name)}
        {...(space.description && {
          line: <bdi className="wrap-anywhere">{named(space.description, 1_000)}</bdi>,
        })}
        actions={
          me.can(manage) && (
            <Button onClick={() => setOpen('change')}>{t('page.shared.change')}</Button>
          )
        }
      />
      <Card>
        <div className="grid min-w-0 gap-x-6 gap-y-1 md:grid-cols-2">
          <dl className="grid min-w-0 grid-cols-[var(--width-state)_minmax(0,1fr)] content-start gap-y-1 text-body">
            <dt className="text-text-muted">{t('page.shared.read')}</dt>
            <dd className="wrap-anywhere">
              <bdi>{who(space.read, nameOf.said)}</bdi>
            </dd>
            <dt className="text-text-muted">{t('page.shared.write')}</dt>
            <dd className="wrap-anywhere">
              <bdi>{who(space.write, nameOf.said)}</bdi>
            </dd>
          </dl>
          {numbers.data && <Numbers numbers={numbers.data} />}
        </div>
        <p className="max-w-(--width-read) text-small text-text-muted">
          {t('page.shared.members')}
        </p>
      </Card>
      {!ready && <Empty text={t('page.shared.making')} action={again} />}
      <Refused error={numbers.error} />
      {ready && lost !== undefined && (
        <Banner tone="warning" title={why(lost, 'space').message} actions={again} />
      )}
      {ready && lost === undefined && (
        <Files
          space={id}
          shelf={shelf}
          shared
          write={me.can('muninn.shared.write')}
          // Not beside an open file: its own end takes away the file, this one the space.
          end={end}
        />
      )}
      {(!ready || lost !== undefined) && end}
      {open === 'change' && (
        <SharedForm
          space={space}
          onAgain={() => query.refetch()}
          onClose={() => setOpen(undefined)}
          onSaved={() => {
            setOpen(undefined);
            void reload();
          }}
        />
      )}
      {open === 'remove' && (
        <ConfirmDialog
          open
          onOpenChange={(next) => !next && setOpen(undefined)}
          title={t('page.shared.remove')}
          description={
            <>
              {t('page.shared.removeText')}
              <Refused error={remove.error} />
            </>
          }
          name={space.name}
          onConfirm={() =>
            remove.act(async () => {
              await api<unknown>('DELETE', sharedRoute(id));
              await navigate('/shared');
              void reload();
            })
          }
          labels={{
            prompt: (name) => t('common.typeToConfirm', { name }),
            confirm: t('page.shared.removeButton'),
            cancel: t('common.cancel'),
            close: t('common.cancel'),
          }}
        />
      )}
    </div>
  );
}
