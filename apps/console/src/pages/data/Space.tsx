// The space of one user. Every role sees its numbers. Its content is opened by a press, by who may,
// after the page has said that a look is recorded; until then nothing of it is asked for.
import { Banner, Button, Card, Field, Textarea } from '@iraven/odin-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { api } from '../../api/client';
import { spaceRoute, useNumbers } from '../../api/hooks/muninn';
import type { AccessRequest, OwnRequest } from '../../api/hooks/muninn';
import { useSetting } from '../../api/hooks/odin';
import { useMember } from '../../auth/useMember';
import { leastRole } from '../../permissions';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Empty, Missing, PageSkeleton } from '../../shell/states';
import { useNameOf } from '../../shell/useNameOf';
import { useAct } from '../access/useAct';
import { moment } from '../platform/Moment';
import { FileById } from './FileById';
import { Files } from './Files';
import { readList, root } from './lists';
import { useShelf } from './look';
import { named } from './names';
import { Numbers } from './Numbers';
import { codeOf, count, Refused, useWhy, wait } from './why';

const needs = 'muninn.content.read';

export default function Space({ title }: { title: string }) {
  const { t } = useTranslation();
  const { user = '' } = useParams();
  const me = useMember();
  // Another word could be the space of the member or a shared one. The first look at one's own space
  // makes it, so that is not asked for either.
  if (!/^usr_[0-9A-Za-z]+$/.test(user))
    return <Missing back="/spaces" title={title} text={t('page.space.noUser')} />;
  if (user === me.id) return <Missing back="/spaces" title={title} text={t('page.space.own')} />;
  return <Of key={user} user={user} />;
}

function Of({ user }: { user: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const numbers = useNumbers(user, true);
  const nameOf = useNameOf([user]);
  const [opened, setOpened] = useState(false);
  const [lost, setLost] = useState<unknown>();
  const onLost = useCallback((error: unknown) => {
    setOpened(false);
    setLost(error);
  }, []);
  // It stands above the files, so that nothing that takes them off the page for a moment, such as
  // numbers that fail, makes them be read again.
  const shelf = useShelf(onLost);
  const missing = codeOf(numbers.error) === 'space_not_found';

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <ObjectHeader
        list={{ to: '/users', label: t('nav.users') }}
        id={user}
        name={t('page.space.of', { who: named(nameOf.name(user) ?? user) })}
        line={
          <Link className="text-link underline" to={`/users/${encodeURIComponent(user)}`}>
            {t('page.space.account')}
          </Link>
        }
      />
      {numbers.isPending && <PageSkeleton />}
      {missing && <Empty text={t('page.space.missing')} />}
      {!missing && (
        <Refused
          error={numbers.error}
          onRetry={() => void numbers.refetch()}
          retrying={numbers.isFetching}
        />
      )}
      {numbers.data && !missing && (
        <>
          <Card>
            <Numbers numbers={numbers.data} />
          </Card>
          {opened ? (
            <>
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 text-body text-text-muted">{t('page.space.recorded')}</p>
                <Button
                  onClick={() => {
                    setOpened(false);
                    shelf.close();
                  }}
                >
                  {t('page.space.close')}
                </Button>
              </div>
              <Files space={user} shelf={shelf} shared={false} write={false} focused />
              <FileById space={user} onLost={shelf.lost} />
            </>
          ) : me.can(needs) ? (
            <Gate
              user={user}
              lost={lost}
              onOpen={() => {
                setLost(undefined);
                setOpened(true);
                readList(shelf.lists, user, 0, root);
              }}
            />
          ) : (
            <Empty
              title={t('page.space.mayNotTitle')}
              text={t('page.space.mayNot', { role: t(`common.role.${leastRole([needs])}`) })}
            />
          )}
        </>
      )}
    </div>
  );
}

interface GateProps {
  user: string;
  /** Why the server closed the space during the last look. */
  lost: unknown;
  onOpen: () => void;
}

/** What stands before the content, by the way this installation lets members open spaces. */
function Gate({ user, lost, onOpen }: GateProps) {
  const { t } = useTranslation();
  const why = useWhy();
  const setting = useSetting('muninn.members.access');
  if (setting.isPending) return <PageSkeleton />;
  const mode = setting.data?.value;
  const closed = lost !== undefined && (
    <Banner
      tone="warning"
      title={
        codeOf(lost) === 'consent_needed' ? t('page.space.noConsent') : why(lost, 'space').message
      }
    />
  );
  if (mode === 'never')
    return <Empty title={t('page.space.neverTitle')} text={t('page.space.never')} />;
  // A word of a newer server is not known to be one that lets anybody in.
  if (mode !== 'logged' && mode !== 'consent') {
    return (
      <Empty
        text={t('page.space.unknown')}
        action={
          <Button loading={setting.isFetching} onClick={() => void setting.refetch()}>
            {t('common.retry')}
          </Button>
        }
      />
    );
  }
  return (
    <section aria-label={t('page.data.files.section')} className="flex min-w-0 flex-col gap-4">
      {closed}
      <Banner tone="info" title={t('page.space.warning')}>
        {t('page.space.warningText')}
      </Banner>
      {mode === 'consent' ? (
        <Ask user={user}>
          <Button onClick={onOpen}>{t('page.space.openWithYes')}</Button>
        </Ask>
      ) : (
        <div>
          <Button variant="primary" onClick={onOpen}>
            {t('page.space.open')}
          </Button>
        </div>
      )}
    </section>
  );
}

const longest = 500;

const ownKey = (user: string) => ['muninn', 'own-request', user] as const;

/** The member's own request, as the server has it; none while there is no answer. */
function useOwnRequest(user: string) {
  return useQuery({
    queryKey: ownKey(user),
    // Asked on arrival and after a request: not by a timer, the focus or a network that is back.
    staleTime: Infinity,
    // What was known is shown when the page comes back to it, and asked again.
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) =>
      api<OwnRequest>('GET', spaceRoute(user, 'access', 'requests'), { signal }).then(
        (answer) => answer.request,
      ),
  });
}

/** Asks the user for access, and says how the member's own request stands. */
function Ask({ user, children }: { user: string; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const [reason, setReason] = useState('');
  const [wrong, setWrong] = useState<string>();
  const stands = useOwnRequest(user);
  const client = useQueryClient();
  const { act, busy, error } = useAct();
  const later = count(error, 'retry_after');
  const said = reason.trim();

  const send = () => {
    // The server counts characters, not the halves of them.
    const why = !said
      ? t('page.space.needReason')
      : [...said].length > longest
        ? t('page.space.longReason', { most: longest })
        : undefined;
    setWrong(why);
    if (why) return;
    void act(async () => {
      const sent = await api<AccessRequest>('POST', spaceRoute(user, 'access', 'requests'), {
        body: { reason: said },
      });
      // The newest state that is known stays, also when the read after it fails.
      client.setQueryData(ownKey(user), { ...sent, retry_after: 0 });
      await stands.refetch();
    });
  };

  if (stands.isPending) return <PageSkeleton />;
  const mine = stands.data;
  const unread = stands.isError && (
    <p role="alert" className="text-body text-danger">
      {t('page.space.unread')}
    </p>
  );
  // What cannot be read does not stand in the way of asking: the server decides.
  const pause = mine?.state === 'refused' ? mine.retry_after : 0;
  if (mine && (mine.state === 'asked' || mine.state === 'granted' || pause > 0)) {
    return (
      <Card>
        <div role="status" className="flex min-w-0 flex-col gap-1">
          <p className="text-body font-semibold">
            {mine.state === 'granted'
              ? mine.until
                ? t('page.space.saidYesUntil', { at: moment(mine.until) })
                : t('page.space.saidYes')
              : mine.state === 'asked'
                ? t('page.space.waiting', { at: moment(mine.asked_at) })
                : t('page.space.askLater', { wait: wait(pause, i18n.language) })}
          </p>
          {unread}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button loading={stands.isFetching} onClick={() => void stands.refetch()}>
            {t('page.space.lookAgain')}
          </Button>
          {children}
        </div>
      </Card>
    );
  }
  return (
    <form
      className="flex min-w-0 flex-col items-start gap-4 rounded-card border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) send();
      }}
    >
      {mine && <p className="text-body">{t('page.space.over')}</p>}
      <p className="max-w-(--width-read) text-body">{t('page.space.askText')}</p>
      <Field label={t('page.space.reason')} help={t('page.space.reasonHelp')} error={wrong}>
        <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} />
      </Field>
      {later !== undefined ? (
        <p role="alert" className="text-body text-danger">
          {t('page.space.askLater', { wait: wait(later, i18n.language) })}
        </p>
      ) : (
        <Refused error={error} of="space" />
      )}
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={busy}>
          {t('page.space.ask')}
        </Button>
        {children}
      </div>
    </form>
  );
}
