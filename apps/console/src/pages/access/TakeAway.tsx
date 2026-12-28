// The one step that takes access away: the ways, and for each what stops, what stays and how
// fast, said before it is done.
import { Button, Drawer, Field, Input, Radio, toast } from '@iraven/odin-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { memberKeys } from '../../api/hooks/heimdall';
import { useSettings } from '../../api/hooks/odin';
import { route, userKeys, useReload, useUser, useUserKeys } from '../../api/hooks/accounts';
import type { User } from '../../api/hooks/accounts';
import { useMember } from '../../auth/useMember';
import { useProof } from '../../auth/useProof';
import { MANAGER } from '../../permissions';
import { Failure } from './common';
import { DialogBody } from './DialogForm';
import { useKeyCalls } from './keyCalls';
import { KeyChoice, useKeyChoice } from './revoke';
import { useAct } from './useAct';

export type Way = 'signout' | 'remove' | 'suspend' | 'delete';

export interface Person {
  id: string;
  email: string;
  name: string;
  role: string;
}

/** The ways that Heimdall would accept from this member for this person. */
export function useWays(person: Person, status: string | undefined): Way[] {
  const me = useMember();
  if (person.id === me.id || status === 'deleted') return [];
  const owner = person.role === 'owner';
  // A manager deals with people without a role only.
  const fixed = owner || (me.role === MANAGER && person.role !== '');
  const allowed: [Way, boolean][] = [
    ['signout', !fixed && me.can('heimdall.users.write')],
    ['remove', !owner && person.role !== '' && me.can('heimdall.members.write')],
    ['suspend', !fixed && status === 'active' && me.can('heimdall.users.write')],
    ['delete', !fixed && me.can('heimdall.users.delete')],
  ];
  return allowed.filter(([, may]) => may).map(([way]) => way);
}

export function TakeAway({
  person,
  first,
  onClose,
  onGone,
}: {
  person: Person;
  /** The way chosen when it opens. */
  first: Way;
  onClose: () => void;
  onGone?: () => void;
}) {
  const { t } = useTranslation();
  const me = useMember();
  const account = useUser(person.id);
  const user = me.can('heimdall.users.read') ? account.data : undefined;
  const offered = useWays(person, user?.status);
  // The way asked for is offered at once; the others once the account is read.
  const ways = offered.includes(first) ? offered : [first, ...offered];
  const [way, setWay] = useState<Way>(first);
  const [typed, setTyped] = useState('');
  const choice = useKeyChoice(person.id);
  const act = useAct();
  const prove = useProof();
  const reloadUsers = useReload(userKeys);
  const reloadMembers = useReload(memberKeys);
  const form = useId();
  // Only what cannot be undone asks for the address.
  const needsName = way === 'delete';
  const needsKeys = way !== 'signout';
  const revoked = needsKeys && choice.ready ? choice.revoke().length : 0;
  const ready = (!needsKeys || choice.ready) && (!needsName || typed === person.email) && !act.busy;

  const suspend = async (revoke: string[]) => {
    const after = await api<User>('PATCH', route('users', person.id), {
      body: {
        version: user?.version,
        status: 'suspended',
        ...(revoke.length && { revoke_keys: revoke }),
      },
    });
    toast({
      id: `suspended-${person.id}`,
      title: t('page.takeAway.suspended', { name: person.name }),
      text: t('page.takeAway.suspendedNote'),
      tone: 'success',
      action: {
        label: t('page.takeAway.undo'),
        onClick: () => void undo(after.version),
      },
    });
  };
  const undo = async (version: number) => {
    try {
      await prove([{ label: t('page.users.activate'), value: person.email || person.name }], () =>
        api<unknown>('PATCH', route('users', person.id), {
          body: { version, status: 'active' },
        }),
      );
      toast({ id: `back-${person.id}`, title: t('page.takeAway.back'), tone: 'success' });
    } catch {
      toast({ id: `back-${person.id}`, title: t('page.takeAway.notBack'), tone: 'warning' });
    } finally {
      await reloadUsers();
    }
  };

  const run = () =>
    act.act(async () => {
      const revoke = needsKeys ? choice.revoke() : [];
      const body = revoke.length ? { body: { revoke_keys: revoke } } : {};
      try {
        if (way === 'signout') await api('DELETE', route('users', person.id, 'sessions'));
        if (way === 'remove') await api('DELETE', route('members', person.id), body);
        if (way === 'delete') await api('DELETE', route('users', person.id), body);
        if (way === 'suspend') await suspend(revoke);
      } catch (thrown) {
        choice.moved(thrown);
        await reloadUsers();
        throw thrown;
      }
      // A deleted account is not read again: its page is left.
      if (way === 'delete') onGone?.();
      await Promise.all([reloadUsers(), reloadMembers()]);
      onClose();
    });

  return (
    <Drawer
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('page.takeAway.title', { name: person.name })}
      labels={{ close: t('common.cancel') }}
      footer={
        <>
          <Button onClick={onClose}>{t('page.takeAway.keep')}</Button>
          <Button
            type="submit"
            form={form}
            variant="danger"
            loading={act.busy}
            disabled={!ready || (way === 'suspend' && !user)}
          >
            {revoked && way !== 'signout'
              ? t(`page.takeAway.and.${way}`, { count: revoked })
              : t(`page.takeAway.way.${way}`)}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void run();
        }}
      >
        <DialogBody drawer>
          <Radio
            aria-label={t('page.takeAway.ways')}
            value={way}
            onValueChange={(next) => {
              setWay(ways.find((one) => one === next) ?? way);
            }}
            options={ways.map((one) => ({ value: one, label: t(`page.takeAway.way.${one}`) }))}
          />
          <Effects way={way} person={person} />
          {needsKeys && <MadeKeys choice={choice} />}
          {needsName && (
            <Field label={t('common.typeToConfirm', { name: person.email })}>
              <Input
                value={typed}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setTyped(event.target.value)}
              />
            </Field>
          )}
          <Failure error={act.error} />
        </DialogBody>
      </form>
    </Drawer>
  );
}

function MadeKeys({ choice }: { choice: ReturnType<typeof useKeyChoice> }) {
  const calls = useKeyCalls();
  return <KeyChoice choice={choice} {...(calls && { note: calls })} />;
}

/** How long one token lives, where the member may read it. */
function Late() {
  const { t } = useTranslation();
  const settings = useSettings('heimdall');
  const minutes = settings.data?.settings.find(
    (one) => one.name === 'heimdall.token.access_minutes',
  )?.value;
  return (
    <>
      {typeof minutes === 'number'
        ? t('page.takeAway.late', { count: minutes })
        : t('page.takeAway.lateUnknown')}
    </>
  );
}

function Effects({ way, person }: { way: Way; person: Person }) {
  const { t } = useTranslation();
  const me = useMember();
  const own = useUserKeys(person.id);
  const calls = useKeyCalls();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.takeAway.${key}`, values ?? {});
  const ownKeys =
    way === 'suspend' || way === 'delete'
      ? (own.data?.keys.filter((key) => !key.revoked_at) ?? [])
      : [];
  const stops = {
    signout: [w('signedOut')],
    remove: [
      person.role && w('loses', { role: t(`common.role.${person.role}`) }),
      w('signedOut'),
    ].filter(Boolean),
    suspend: [w('signedOut'), w('noSignIn')],
    delete: [w('signedOut'), w('gone'), w('forGood')],
  }[way];
  const stays = {
    signout: [w('signInAgain'), w('keysStay'), w('allStays')],
    remove: [w('accountStays'), w('ownKeysStay')],
    suspend: [w('kept'), w('canUndo')],
    delete: [w('record')],
  }[way];

  return (
    <div aria-live="polite" className="flex min-w-0 flex-col gap-2">
      <h3 className="text-body font-semibold">{w('stops')}</h3>
      <ul className="list-disc ps-5 text-body wrap-anywhere">
        {stops.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {ownKeys.map((key) => (
          <li key={key.id}>
            <bdi>
              {calls
                ? w('ownKey', { name: key.name, calls: calls(key.id ?? '') })
                : w('ownKeyPlain', { name: key.name })}
            </bdi>
          </li>
        ))}
        {(way === 'suspend' || way === 'delete') && own.isError && <li>{w('ownUnknown')}</li>}
        <li>{me.can('odin.settings.read') ? <Late /> : w('lateUnknown')}</li>
      </ul>
      <h3 className="text-body font-semibold">{w('stays')}</h3>
      <ul className="list-disc ps-5 text-body wrap-anywhere">
        {stays.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
