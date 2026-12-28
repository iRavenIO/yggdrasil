// Asks for a proof of who is here, over the page, when the server refuses a write without a recent
// one. What was typed on the page stays in the page. The password goes from its field to Heimdall, at
// this origin, and is held nowhere else: not in the state, not in an error, not in a cache.
import { Button, Dialog, Field, Input, Radio } from '@iraven/odin-ui';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError, renewAfresh } from '../api/client';
import { detail, shown } from '../api/errors';
import { keepPressed } from '../shell/held';
import { isRecord, textOf } from '../shell/read';
import type { Auth } from './oidc';
import { ProofContext } from './useProof';
import type { Change, Prove } from './useProof';

// Written here, and not taken from an answer: no answer says where a password goes.
const PROOF = '/heimdall/v1/me/proof';
const ME = '/heimdall/v1/me';

const known = ['password', 'code', 'passkey', 'email_code', 'link_by_mail', 'link_by_command'];
type Typed = 'password' | 'code';

interface Waiting {
  changes: Change[];
  refusal: unknown;
  go: () => void;
  stop: (why: unknown) => void;
}

interface Asked {
  /** Whose proof is asked for, as Heimdall names them. */
  person?: string | undefined;
  /** Undefined while it is being read. */
  ways?: string[] | undefined;
}

type View = { kind: 'ask'; changes: Change[] } | { kind: 'refused' };

const wantsProof = (thrown: unknown) =>
  thrown instanceof ApiError &&
  thrown.status === 403 &&
  detail(thrown.details, 'reason') === 'sign_in_again';

const idOf = (auth: Auth) => {
  const state = auth.state();
  return state.status === 'member' ? state.member.id : '';
};

export function ProofProvider({ auth, children }: { auth: Auth; children: ReactNode }) {
  const [view, setView] = useState<View>();
  const [asked, setAsked] = useState<Asked>({});
  const waiting = useRef<Waiting[]>([]);
  const release = useRef<() => void>(undefined);

  const settle = useCallback((each: (one: Waiting) => void) => {
    const all = waiting.current;
    waiting.current = [];
    release.current?.();
    release.current = undefined;
    setView(undefined);
    setAsked({});
    all.forEach(each);
  }, []);
  // Whoever leaves the page sends nothing more from it.
  useEffect(() => () => settle((one) => one.stop(one.refusal)), [settle]);

  const read = useCallback(async () => {
    const who = idOf(auth);
    const [me, proof] = await Promise.allSettled([
      api<unknown>('GET', ME),
      api<unknown>('GET', PROOF),
    ]);
    const account = me.status === 'fulfilled' && isRecord(me.value) ? me.value : {};
    const answer = proof.status === 'fulfilled' && isRecord(proof.value) ? proof.value : {};
    const ways = Array.isArray(answer['ways']) ? answer['ways'] : [];
    const isMine = who !== '' && account['id'] === who;
    const person = isMine ? textOf(account['email']) || textOf(account['display_name']) : '';
    setAsked({
      person,
      // Nobody is asked for a password without being told whose.
      ways: known.filter((way) => ways.includes(way) && (person || !isTyped(way))),
    });
  }, [auth]);

  const prove = useCallback<Prove>(
    async (changes, send) => {
      const back = keepPressed();
      const field = document.activeElement;
      try {
        return await send();
      } catch (first) {
        if (!wantsProof(first)) throw first;
        await new Promise<void>((go, stop) => {
          waiting.current.push({ changes, refusal: first, go, stop });
          setView({ kind: 'ask', changes: waiting.current.flatMap((one) => one.changes) });
          if (waiting.current.length > 1) return;
          release.current = auth.hold();
          void read();
        }).finally(() => focusAgain(field));
      }
      back();
      try {
        return await send();
      } catch (second) {
        // Over the question for another write it would hide that one; the page still says it.
        if (wantsProof(second) && waiting.current.length === 0) {
          setView({ kind: 'refused' });
          void read();
        }
        throw second;
      }
    },
    [auth, read],
  );

  return (
    <ProofContext value={prove}>
      {children}
      {view?.kind === 'ask' && (
        <Ask
          auth={auth}
          changes={view.changes}
          {...asked}
          done={() => settle((one) => one.go())}
          cancel={() => settle((one) => one.stop(one.refusal))}
        />
      )}
      {view?.kind === 'refused' && (
        <StillRefused ways={asked.ways} close={() => setView(undefined)} />
      )}
    </ProofContext>
  );
}

const isTyped = (way: string): way is Typed => way === 'password' || way === 'code';

/**
 * A switch is off while its write runs, and the browser then takes the focus from it. It gets the
 * focus back as soon as it can have it, unless the person has gone elsewhere.
 */
function focusAgain(field: Element | null) {
  if (!(field instanceof HTMLElement) || field === document.body) return;
  let left = 50;
  const timer = window.setInterval(() => {
    const isLost = document.activeElement === null || document.activeElement === document.body;
    if (field.isConnected && isLost && !field.matches(':disabled')) field.focus();
    if (--left === 0 || !field.isConnected || document.activeElement === field)
      window.clearInterval(timer);
  }, 100);
}

function Ask({
  auth,
  changes,
  person,
  ways,
  done,
  cancel,
}: Asked & { auth: Auth; changes: Change[]; done: () => void; cancel: () => void }) {
  const { t, i18n } = useTranslation();
  const form = useId();
  const typed = (ways ?? []).filter(isTyped);
  const [chosen, setChosen] = useState<Typed>();
  const way = chosen ?? typed[0];
  const field = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string>();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const { open, isReady, note, alarm } = useWindow(auth, done);
  const told = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // On a phone it stands below what is seen.
    if (note || alarm) told.current?.scrollIntoView?.({ block: 'nearest' });
  }, [note, alarm]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = field.current;
    if (busy || !way || !input) return;
    if (!input.value) return setWrong(t(`page.proof.missing.${way}`));
    setBusy(true);
    setWrong(undefined);
    try {
      await api<unknown>('POST', PROOF, { body: { [way]: input.value } });
      // The token of before still says the old time.
      await renewAfresh();
      if (alive.current) done();
    } catch (thrown) {
      if (!alive.current) return;
      const { code, message } = shown(i18n, thrown);
      setWrong(
        code === 'invalid_credentials'
          ? t(`page.proof.wrong.${way}`)
          : code === 'rate_limited'
            ? t('page.proof.tooMany')
            : message,
      );
      input.focus();
    } finally {
      input.value = '';
      if (alive.current) setBusy(false);
    }
  };

  return (
    <Dialog
      open
      // A press beside it, on the way back from the other window, must not throw the change away.
      dismissible={false}
      keeps={false}
      onOpenChange={cancel}
      title={t('page.proof.title')}
      description={t('page.proof.text')}
      labels={{ cancel: t('common.cancel') }}
      footer={
        <>
          <Button variant={way ? 'secondary' : 'primary'} disabled={!isReady} onClick={open}>
            {t('page.proof.window')}
          </Button>
          {way && (
            <Button type="submit" form={form} variant="primary" loading={busy}>
              {t('page.proof.send')}
            </Button>
          )}
        </>
      }
    >
      <dl className="flex min-w-0 flex-col gap-2 text-body wrap-anywhere">
        {person && (
          <div>
            <dt className="text-small text-text-muted">{t('page.proof.person')}</dt>
            <dd>{person}</dd>
          </div>
        )}
        <div>
          <dt className="text-small text-text-muted">{t('page.proof.changes')}</dt>
          {changes.map(({ label, value }, at) => (
            <dd key={at}>{t('page.proof.change', { label, value: value || t('common.none') })}</dd>
          ))}
        </div>
      </dl>
      {!ways && <p role="status">{t('common.loading')}</p>}
      {way && (
        <form
          id={form}
          noValidate
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-3"
        >
          {typed.length > 1 && (
            <Radio
              aria-label={t('page.proof.with')}
              value={way}
              disabled={busy}
              onValueChange={(next) => {
                if (!isTyped(next)) return;
                setChosen(next);
                setWrong(undefined);
              }}
              options={typed.map((one) => ({ value: one, label: t(`page.proof.field.${one}`) }))}
            />
          )}
          <Field label={t(`page.proof.field.${way}`)} error={wrong}>
            <Input
              // Another field for another thing: what was typed for one is never sent as the other.
              key={way}
              ref={field}
              autoFocus
              type={way === 'password' ? 'password' : 'text'}
              autoComplete={way === 'password' ? 'current-password' : 'one-time-code'}
              // A recovery code has letters, so a phone shows its whole keyboard.
              {...(way === 'code' && { autoCapitalize: 'none', spellCheck: false })}
              onChange={() => setWrong(undefined)}
            />
          </Field>
        </form>
      )}
      {ways && (way ? isInWindow(ways) && <p>{t('page.proof.orWindow')}</p> : <Ways ways={ways} />)}
      {/* Both stay in the page, so that a screen reader hears what comes into them. */}
      <div ref={told}>
        {' '}
        <p role="status" className="empty:hidden">
          {note}
        </p>
        <p role="alert" className="text-danger empty:hidden">
          {alarm}
        </p>
      </div>{' '}
    </Dialog>
  );
}

const isInWindow = (ways: string[]) => ways.includes('passkey') || ways.includes('email_code');

/** The sign-in in a window of its own, for a proof that this page cannot take itself. */
function useWindow(auth: Auth, done: () => void) {
  const { t, i18n } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [note, setNote] = useState<string>();
  const [alarm, setAlarm] = useState<string>();
  // Each sign-in that did not work readies the next one.
  const [tries, setTries] = useState(0);
  const opened = useRef<Window | null>(null);
  const finish = useRef(done);
  useEffect(() => {
    finish.current = done;
  });

  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    const close = () => {
      opened.current?.close();
      opened.current = null;
    };
    auth
      .prove(idOf(auth), (outcome, why) => {
        close();
        if (outcome === 'same') return finish.current();
        setNote(undefined);
        setAlarm(
          outcome === 'other'
            ? t('page.proof.other')
            : `${t('page.proof.failed')} ${why ? shown(i18n, why).message : ''}`.trim(),
        );
        setUrl(undefined);
        setTries((n) => n + 1);
      })
      .then(
        (made) => {
          if (gone) return made.stop();
          stop = made.stop;
          setUrl(made.url);
        },
        () => !gone && setAlarm(t('page.proof.failed')),
      );
    return () => {
      gone = true;
      stop?.();
      close();
    };
    // One sign-in is readied for one try.
  }, [auth, tries, t, i18n]);

  const open = () => {
    if (!url) return;
    opened.current?.close();
    // First empty: a window opened with noopener never says whether the browser blocked it.
    const next = window.open('', '_blank', 'popup,width=520,height=720');
    opened.current = next;
    setAlarm(next ? undefined : t('page.proof.blocked'));
    setNote(next ? t('page.proof.opened') : undefined);
    if (!next) return;
    // A provider's page in there gets no hold of this one.
    next.opener = null;
    next.location.replace(url);
  };
  return { open, isReady: url !== undefined, note, alarm };
}

function Ways({ ways }: { ways: string[] }) {
  const { t } = useTranslation();
  if (ways.length === 0) return <p>{t('page.proof.way.any')}</p>;
  return (
    <ul className="flex list-disc flex-col gap-2 ps-5 text-body wrap-anywhere">
      {ways.map((way) => (
        <li key={way}>{t(`page.proof.way.${way}`)}</li>
      ))}
    </ul>
  );
}

/** The proof was given and did not count. Nobody is asked again by itself: the ways out, in words. */
function StillRefused({ ways, close }: { ways?: string[] | undefined; close: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open
      keeps={false}
      onOpenChange={close}
      title={t('page.proof.stillTitle')}
      description={t('page.proof.still')}
      labels={{ close: t('page.proof.close') }}
    >
      {ways ? <Ways ways={ways} /> : <p role="status">{t('common.loading')}</p>}
    </Dialog>
  );
}
