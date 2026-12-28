import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  DatePicker,
  Dialog,
  Field,
  Input,
  Link,
  PageHeader,
  SecretOnce,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import {
  keyKeys,
  makeKey,
  useKeys,
  useMembers,
  useRest,
  useRevokeKey,
} from '../../api/hooks/heimdall';
import type { Key } from '../../api/hooks/heimdall';
import { useMember } from '../../auth/useMember';
import { useProof } from '../../auth/useProof';
import { keyScopes, scopesFor } from '../../permissions';
import { useControlWords } from '../../shell/control-words';
import { Empty, PageSkeleton, PageState } from '../../shell/states';
import { useAsked } from '../../shell/useAsked';
import { lastSecondOf, today, zone } from '../meter/days';
import {
  dayOf,
  Facts,
  Failure,
  KeyState,
  When,
  keyOver,
  wideName,
  RowEnd,
  rowEnds,
} from './common';
import { DialogBody, DialogFoot } from './DialogForm';
import { FilterSelect } from './FilterSelect';

const ALL = 'all';
const FORMER = 'former';
const products = ['heimdall', 'odin', 'huginn', 'saga', 'muninn'];
const productOf = (scope: string) => (scope === 'act_for_user' ? 'heimdall' : scope.split('.')[0]);

export default function Keys({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const owner = search.get('owner') === 'user' ? 'user' : 'installation';
  const maker = search.get('maker') ?? ALL;
  const keys = useKeys(owner);
  const members = useMembers();
  const revoke = useRevokeKey();
  const [secret, setSecret] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Key>();
  const mayWrite = me.can('heimdall.keys.write');
  const [making, setMaking] = useAsked(mayWrite);

  // The route takes no maker. A list filtered by one is true only when every page is here, and so
  // is the word that a maker is no member.
  const filtered = maker !== ALL;
  useRest(members, true);
  useRest(keys, filtered || id !== undefined);
  const people = members.data?.pages.flatMap((page) => page.members ?? []) ?? [];
  const names = new Map(
    people.map((one) => [one.user?.id ?? '', one.user?.display_name || one.user?.email || '']),
  );
  const allMembers = members.data !== undefined && !members.hasNextPage;
  const rows = keys.data?.pages.flatMap((page) => page.keys ?? []) ?? [];
  const former = (key: Key) => allMembers && !names.has(key.created_by ?? '');
  const shown = rows.filter((key) => {
    if (!filtered) return true;
    return maker === FORMER ? former(key) : key.created_by === maker;
  });
  const incomplete =
    filtered && !keys.isError && !members.isError && (keys.hasNextPage || !allMembers);
  const madeBy = (key: Key) =>
    names.get(key.created_by ?? '') ??
    (former(key) && key.created_by
      ? t('page.keys.formerMaker', { id: key.created_by })
      : (key.created_by ?? ''));
  const opened = id === undefined ? undefined : rows.find((key) => key.id === id);

  const set = (name: string, value: string | null) =>
    setSearch((before) => {
      const next = new URLSearchParams(before);
      if (value === null) next.delete(name);
      else next.set(name, value);
      return next;
    });

  const ask = (key: Key) => {
    revoke.reset();
    setRevoking(key);
  };

  const columns: ColumnDef<Key>[] = [
    {
      id: 'name',
      header: t('page.keys.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row: { original: key } }) => (
        <Link asChild>
          <RouterLink
            className={keyOver(key) ? 'text-text-muted' : 'font-semibold'}
            to={`/keys/${key.id}?${search}`}
          >
            {key.name}
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'hint',
      header: t('page.keys.hint'),
      wideOnly: 'wide',
      cell: ({ row }) => <code className="font-mono text-code">{row.original.hint}</code>,
    },
    {
      id: 'by',
      header: t('page.keys.madeBy'),
      cut: true,
      cell: ({ row }) => madeBy(row.original),
    },
    {
      id: 'scopes',
      header: t('page.keys.scopes'),
      align: 'end',
      wideOnly: true,
      cell: ({ row: { original: key } }) => (
        <span title={key.scopes?.join(', ')}>
          {key.scopes?.length ?? 0} <span className="sr-only">{key.scopes?.join(', ')}</span>
        </span>
      ),
    },
    {
      id: 'used',
      header: t('page.keys.lastUsed'),
      cell: ({ row }) => <When at={row.original.last_used_on} />,
    },
    {
      id: 'expires',
      header: t('page.keys.expires'),
      wideOnly: true,
      cell: ({ row }) => <When at={row.original.expires_at} />,
    },
    {
      id: 'state',
      header: t('page.keys.state'),
      onCard: 'state',
      cell: ({ row }) => <KeyState of={row.original} />,
    },
  ];
  if (mayWrite) {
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
              aria-label={t('page.keys.revokeOf', { name: key.name })}
              onClick={() => ask(key)}
            >
              {t('page.keys.revoke')}
            </Button>
          </RowEnd>
        ),
    });
  }

  const make = mayWrite ? (
    <Button variant="primary" onClick={() => setMaking(true)}>
      {t('page.keys.make')}
    </Button>
  ) : undefined;

  const makeFirst = mayWrite && (
    <Button onClick={() => setMaking(true)}>{t('page.keys.make')}</Button>
  );

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${wideName} ${rowEnds}`}>
      <PageHeader title={title} description={t('page.keys.text')} actions={make} />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <FilterSelect
          label={t('page.keys.kind')}
          value={owner}
          set={owner === 'user'}
          onChange={(next) => set('owner', next === 'user' ? next : null)}
          options={[
            { value: 'installation', label: t('page.keys.installationKeys') },
            { value: 'user', label: t('page.keys.userKeys') },
          ]}
        />
        <FilterSelect
          label={t('page.keys.madeBy')}
          value={maker}
          set={filtered}
          onChange={(next) => set('maker', next === ALL ? null : next)}
          options={[
            { value: ALL, label: t('page.keys.madeByAnyone') },
            { value: FORMER, label: t('page.keys.noLongerMember') },
            ...[...names].map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      {filtered && members.isError && <Failure error={members.error} />}
      {incomplete ? (
        <PageSkeleton shape="table" />
      ) : (
        <PageState
          query={keys}
          isEmpty={(data) => !data.pages.some((page) => page.keys?.length)}
          empty={{ title: t('page.keys.empty'), text: t('page.keys.emptyText'), action: makeFirst }}
          shape="table"
          what={t('page.keys.notRead')}
        >
          {() =>
            filtered && shown.length === 0 ? (
              <Empty
                title={t('page.keys.noneOfMaker')}
                text={t('page.keys.noneOfMakerText')}
                action={
                  <Button onClick={() => set('maker', null)}>{t('page.keys.showAll')}</Button>
                }
              />
            ) : (
              <DataTable
                columns={columns}
                rows={shown}
                rowId={(key) => key.id ?? ''}
                hasMore={keys.hasNextPage}
                onLoadMore={() => void keys.fetchNextPage()}
                onRowOpen={(key) => void navigate(`/keys/${key.id}?${search}`)}
                empty={{ title: t('page.keys.empty') }}
                labels={{ table: title, loadMore: t('common.loadMore') }}
              />
            )
          }
        </PageState>
      )}
      {id !== undefined && keys.data && (opened || !keys.hasNextPage) && (
        <Dialog
          open
          onOpenChange={() => void navigate(`/keys?${search}`)}
          title={opened?.name ?? t('page.keys.notHere')}
          labels={{ close: t('common.cancelClose') }}
          {...(opened &&
            mayWrite &&
            !opened.revoked_at && {
              footer: (
                <Button
                  variant="danger"
                  onClick={() => {
                    void navigate(`/keys?${search}`);
                    ask(opened);
                  }}
                >
                  {t('page.keys.revoke')}
                </Button>
              ),
            })}
        >
          {opened && (
            <Facts
              single="pairs"
              of={[
                [t('page.keys.state'), <KeyState key="state" of={opened} />],
                [
                  t('page.keys.hint'),
                  <code key="hint" className="font-mono text-code">
                    {opened.hint}
                  </code>,
                ],
                [t('page.keys.lastUsed'), <When key="used" at={opened.last_used_on} />],
                [t('page.keys.expires'), <When key="expires" at={opened.expires_at} />],
                [
                  t('page.keys.id'),
                  <span key="id" className="font-mono text-code break-all select-all">
                    {opened.id}
                  </span>,
                ],
                [t('page.keys.madeBy'), madeBy(opened)],
                [
                  t('page.keys.scopes'),
                  <ul key="scopes" className="flex flex-col gap-1">
                    {opened.scopes?.map((scope) => (
                      <li key={scope} className="font-mono text-code break-all">
                        {me.isOn(productOf(scope) ?? 'odin')
                          ? scope
                          : t('common.notInstalled', { name: scope })}
                      </li>
                    ))}
                  </ul>,
                ],
              ]}
            />
          )}
        </Dialog>
      )}
      {making && (
        <MakeKey
          onClose={() => setMaking(false)}
          onMade={(made) => {
            setMaking(false);
            setSecret(made);
          }}
        />
      )}
      <SecretOnce
        secret={secret}
        onClose={() => setSecret(null)}
        labels={{
          title: t('page.keys.secretTitle'),
          warning: t('page.keys.secretWarning'),
          secret: t('page.keys.secret'),
          copy: t('common.copy'),
          copied: t('common.copied'),
          copyFailed: t('common.copyFailed'),
          done: t('page.keys.saved'),
        }}
      />
      {revoking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRevoking(undefined)}
          title={t('page.keys.revokeTitle', { name: revoking.name })}
          description={
            <>
              {t('page.keys.revokeText', { name: revoking.name })}
              <Failure error={revoke.error} />
            </>
          }
          name={revoking.name ?? ''}
          onConfirm={() => revoke.mutateAsync(revoking.id ?? '')}
          labels={{
            prompt: (name) => t('common.typeToConfirm', { name }),
            confirm: t('page.keys.revoke'),
            cancel: t('common.cancel'),
            close: t('common.cancel'),
          }}
        />
      )}
    </div>
  );
}

function MakeKey({ onClose, onMade }: { onClose: () => void; onMade: (secret: string) => void }) {
  const { t, i18n } = useTranslation();
  const controls = useControlWords();
  const me = useMember();
  const client = useQueryClient();
  const offered = scopesFor(me.role).filter((scope) => me.isOn(productOf(scope) ?? 'odin'));
  const [name, setName] = useState('');
  const [until, setUntil] = useState('');
  const [badDay, setBadDay] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState(false);
  const prove = useProof();
  // State is too late against two presses in one turn.
  const pressed = useRef(false);

  const refused =
    error instanceof ApiError && detail(error.details, 'field') === 'scopes'
      ? detail(error.details, 'scope')
      : '';

  const submit = async () => {
    // A day that is not understood is not the same as no day: the key would never end.
    if (pressed.current || badDay) return;
    pressed.current = true;
    setWorking(true);
    setError(undefined);
    try {
      const changes = [
        { label: t('page.keys.make'), value: name.trim() },
        { label: t('page.keys.scopes'), value: chosen.join(', ') },
        {
          label: t('page.keys.expires'),
          value: until ? dayOf(new Date(lastSecondOf(until)), i18n.language) : t('common.never'),
        },
      ];
      const made = await prove(changes, () =>
        makeKey({
          name: name.trim(),
          scopes: chosen,
          // The key works until the end of that day, in the member's time zone.
          ...(until && { expires_at: lastSecondOf(until) }),
        }),
      );
      void client.invalidateQueries({ queryKey: keyKeys });
      onMade(made.secret ?? '');
    } catch (failed) {
      setError(failed);
      setWorking(false);
      pressed.current = false;
    }
  };

  return (
    <Dialog
      open
      onOpenChange={() => !pressed.current && onClose()}
      title={t('page.keys.make')}
      labels={{ close: t('common.cancel') }}
    >
      <form
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody>
          <Field label={t('page.keys.name')}>
            <Input value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t('page.keys.expiresOptional')}>
            <DatePicker
              labels={controls.date}
              value={until}
              min={() => today(zone())}
              onValueChange={(day, problem) => {
                setUntil(day);
                setBadDay(problem !== null);
              }}
            />
          </Field>
          {products.map((product) => {
            const scopes = offered.filter((scope) => productOf(scope) === product);
            if (scopes.length === 0) return null;
            return (
              <fieldset key={product} className="flex min-w-0 flex-col">
                <legend className="mb-1 font-semibold">{t(`products.${product}`)}</legend>
                {scopes.map((scope) => (
                  <Checkbox
                    key={scope}
                    label={t('page.keys.scopeLabel', { scope, text: t(`scopes.${scope}`) })}
                    checked={chosen.includes(scope)}
                    onCheckedChange={(on) =>
                      setChosen((before) =>
                        on === true ? [...before, scope] : before.filter((one) => one !== scope),
                      )
                    }
                  />
                ))}
              </fieldset>
            );
          })}
          {refused && (
            <p role="alert" className="text-body text-danger">
              {t('page.keys.refusedScope', {
                scope: refused,
                text: Object.hasOwn(keyScopes, refused) ? t(`scopes.${refused}`) : '',
              })}
            </p>
          )}
          <Failure error={error} />
        </DialogBody>
        <DialogFoot onClose={onClose} disabled={working}>
          <Button
            type="submit"
            variant="primary"
            loading={working}
            disabled={!name.trim() || chosen.length === 0 || badDay}
          >
            {t('page.keys.create')}
          </Button>
        </DialogFoot>
      </form>
    </Dialog>
  );
}
