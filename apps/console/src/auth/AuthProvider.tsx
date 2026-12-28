import { Button, Dialog, ErrorState, Link, StaysAbove } from '@iraven/odin-ui';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { errorLabels, shown } from '../api/errors';
import { useIsOn } from '../api/products';
import { holdsText } from '../shell/held';
import type { Auth } from './oidc';
import { ProofProvider } from './Proof';
import { AuthContext } from './useMember';

interface Props {
  auth: Auth;
  /** Shown to whoever has no session, in place of sending them to sign in. */
  hold?: ReactNode;
  children?: ReactNode;
}

export function AuthProvider({ auth, hold, children }: Props) {
  const state = useSyncExternalStore(auth.subscribe, auth.state);
  const { t, i18n } = useTranslation();
  const isOn = useIsOn();

  useEffect(() => void auth.start(), [auth]);
  const held = hold !== undefined;
  const member = state.status === 'member' ? state.member : undefined;
  // Who the page was drawn for, and, once the session has ended, whether the page holds typed text.
  const [last, setLast] = useState(member);
  const [kept, setKept] = useState<'keep' | 'other'>();
  if (member && member !== last) {
    setLast(member);
    setKept(undefined);
  }
  const ending = state.status === 'signed_out' && !!last && !kept;
  if (ending && holdsText()) setKept('keep');
  useEffect(() => {
    if (state.status !== 'signed_out' || held || kept || (last && holdsText())) return;
    const { pathname, search, hash } = window.location;
    void auth.signIn(pathname + search + hash);
  }, [auth, state.status, held, kept, last]);

  const shownFor = member ?? (kept === 'keep' ? last : undefined);
  const value = useMemo(
    () =>
      shownFor && {
        member: shownFor,
        signOut: () => void auth.signOut(),
      },
    [auth, shownFor],
  );

  if (kept === 'other') return <Left />;
  if (value) {
    return (
      <AuthContext value={value}>
        <ProofProvider auth={auth}>{children}</ProofProvider>
        {!member && <Ended auth={auth} other={() => setKept('other')} />}
      </AuthContext>
    );
  }
  if (state.status === 'handed_over') {
    return <HandedOver />;
  }
  if (state.status === 'signed_out' && held) return hold;
  if (state.status === 'not_member') {
    return (
      <main>
        <h1>{t('page.notMember.title')}</h1>
        {/* The portal is Draupnir, at the root of the installation. */}
        {isOn('draupnir') && (
          <p>
            <a href="/">{t('page.notMember.portal')}</a>
          </p>
        )}
        <Button onClick={() => void auth.signOut()}>{t('common.signOut')}</Button>
      </main>
    );
  }
  if (state.status === 'loading' && state.error) {
    return (
      <ErrorState
        error={shown(i18n, state.error)}
        onRetry={() => void auth.start()}
        labels={errorLabels(t)}
      />
    );
  }
  return <p role="status">{t('common.loading')}</p>;
}

/** In a window that only finished a sign-in which another one waits for. */
export function HandedOver() {
  const { t } = useTranslation();
  return (
    <main className="p-4">
      <h1>{t('page.ended.doneTitle')}</h1>
      <p role="status">{t('page.ended.done')}</p>
    </main>
  );
}

/** Over a page with typed text: the page stays, and the sign-in happens in another tab. */
function Ended({ auth, other }: { auth: Auth; other: () => void }) {
  const { t } = useTranslation();
  const { i18n } = useTranslation();
  const [url, setUrl] = useState<string>();
  // Each sign-in that did not work readies the next one, with why.
  const [tries, setTries] = useState(0);
  const [why, setWhy] = useState<string>();
  // Put away, the dialog leaves the text to be read and copied; it comes back on a press.
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    void auth
      .again((who, error) => {
        if (who === 'other') return other();
        if (who !== 'refused') return;
        setWhy(error ? shown(i18n, error).message : t('page.notMember.title'));
        setUrl(undefined);
        setOpen(true);
        setTries((n) => n + 1);
      })
      .then((made) => {
        if (gone) return made.stop();
        stop = made.stop;
        setUrl(made.url);
      });
    return () => {
      gone = true;
      stop?.();
    };
    // One sign-in is readied for one try.
  }, [auth, tries]);
  return (
    <>
      {!open && (
        <StaysAbove label={t('page.ended.title')}>
          <Button onClick={() => setOpen(true)}>{t('page.ended.title')}</Button>
        </StaysAbove>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('page.ended.title')}
        description={t('page.ended.text')}
        labels={{ close: t('common.close') }}
      >
        {why && (
          <p role="alert">
            {t('page.ended.failed')} {why}
          </p>
        )}
        {url && (
          <Link href={url} target="_blank" rel="noopener">
            {t('page.ended.again')}
          </Link>
        )}
      </Dialog>
    </>
  );
}

function Left() {
  const { t } = useTranslation();
  return (
    <main className="flex flex-col items-start gap-3 p-4">
      <h1>{t('page.ended.otherTitle')}</h1>
      <p role="alert">{t('page.ended.other')}</p>
      {/* A full load: the new person starts with nothing of the page before. */}
      <Button onClick={() => window.location.assign('/console/')}>{t('page.ended.go')}</Button>
    </main>
  );
}
