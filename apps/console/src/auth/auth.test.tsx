// @vitest-environment jsdom
import { Dialog, DialogWords } from '@iraven/odin-ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { api, renew } from '../api/client';
import { i18n } from '../i18n';
import { at, heimdall, signedIn } from '../test/fake';
import { AuthProvider } from './AuthProvider';
import { consolePath, createAuth, REFRESH_KEY } from './oidc';
import type { Auth } from './oidc';
import type { Locks } from './tab';
import { useMember } from './useMember';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/console/');
  Object.assign(log, { renewals: [], revoked: [], issued: [], expiresIn: 600, next: 1 });
  log.role = 'admin';
  log.sub = 'usr_1';
});
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function Who() {
  const member = useMember();
  return (
    <p>
      {member.id} {member.role} {String(member.can('heimdall.config.write'))}
    </p>
  );
}

const show = (auth: Auth) =>
  render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider auth={auth}>
        <Who />
      </AuthProvider>
    </I18nextProvider>,
  );

const everything = (storage: Storage) =>
  Object.fromEntries(
    Array.from({ length: storage.length }, (_, i) => {
      const key = storage.key(i) ?? '';
      return [key, storage.getItem(key)];
    }),
  );

/** Goes to sign-in, then comes back to the callback as Heimdall would send the browser. */
async function signInFrom(path: string) {
  const went: string[] = [];
  const go = (url: string) => went.push(url);
  await createAuth({ go, locks: undefined }).signIn(path);
  const to = new URL(went[0] ?? '');
  log.nonce = to.searchParams.get('nonce') ?? '';
  const before = everything(window.sessionStorage);
  window.history.replaceState(null, '', `/console/callback?code=c1&state=${state(to)}`);
  const auth = createAuth({ go, locks: undefined });
  await auth.start();
  return { auth, to, before, went };
}
const state = (url: URL) => url.searchParams.get('state') ?? '';

test('RefreshTokenOnlyInSessionStorage_AccessTokenNever', async () => {
  const printed = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
    vi.spyOn(console, level),
  );
  const { auth, to, before } = await signInFrom('/console/access/users?q=a');
  expect(to.origin + to.pathname).toBe(at('/heimdall/authorize'));
  expect(to.searchParams.get('code_challenge_method')).toBe('S256');
  expect(to.searchParams.get('client_id')).toBe('cli_yggdrasil');
  expect(to.searchParams.get('scope')).toBe('openid profile email offline_access');
  // Before the callback: only the state of the sign-in, with its verifier.
  expect(Object.keys(before)).toEqual([`oidc.${state(to)}`]);
  expect(before[`oidc.${state(to)}`]).toContain('code_verifier');

  expect(auth.state().status).toBe('member');
  expect(window.location.pathname + window.location.search).toBe('/console/access/users?q=a');
  expect(everything(window.sessionStorage)).toEqual({ [REFRESH_KEY]: 'refresh-1' });
  await renew();
  expect(everything(window.sessionStorage)).toEqual({ [REFRESH_KEY]: 'refresh-2' });
  expect(everything(window.localStorage)).toEqual({});
  const leaks = [window.location.href, to.href, JSON.stringify(printed.map((p) => p.mock.calls))];
  expect(log.issued).toHaveLength(2);
  for (const token of [...log.issued, 'refresh-1', 'refresh-2']) {
    for (const place of leaks) expect(place).not.toContain(token);
  }
});

test('NoRole_ShowsNotMember', async () => {
  log.role = undefined;
  const { auth } = await signedIn();
  show(auth);
  expect(screen.getByRole('heading').textContent).toBe(
    'This account is not a member of the console',
  );
  expect(screen.getByRole('link').getAttribute('href')).toBe('/');
  expect(screen.queryByText(/usr_1/)).toBeNull();
});

test('a member is shown what the role holds', async () => {
  log.role = 'reader';
  const { auth } = await signedIn();
  show(auth);
  expect(screen.getByText('usr_1 reader false')).toBeTruthy();
});

test('with no session the provider goes to sign-in and remembers the path', async () => {
  window.history.replaceState(null, '', '/console/models?tab=2');
  const went: string[] = [];
  show(createAuth({ go: (url) => went.push(url), locks: undefined }));
  await expect.poll(() => went.length).toBe(1);
  const key = `oidc.${state(new URL(went[0] ?? ''))}`;
  expect(JSON.parse(window.sessionStorage.getItem(key) ?? '{}').data).toBe('/console/models?tab=2');
});

test('SignOut_RevokesAndClears', async () => {
  const { auth, went } = await signedIn();
  await auth.signOut();
  expect(log.revoked).toEqual(['refresh-1']);
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
  expect(auth.session.token()).toBeUndefined();
  // Through Heimdall, whose cookie would sign the member in again.
  const out = new URL(went[0] ?? '');
  expect(went).toHaveLength(1);
  expect(out.origin + out.pathname).toBe(at('/heimdall/logout'));
  expect(Object.fromEntries(out.searchParams)).toEqual({
    client_id: 'cli_yggdrasil',
    post_logout_redirect_uri: at('/console/'),
  });
});

test('a member whose new token is refused too is asked, not signed in silently', async () => {
  const { auth, went } = await signedIn();
  server.use(http.get(at('/odin/v1/settings'), () => HttpResponse.json({}, { status: 401 })));
  await expect(api('GET', '/odin/v1/settings')).rejects.toMatchObject({ status: 401 });
  await auth.signIn('/console/');
  expect(new URL(went[0] ?? '').searchParams.get('prompt')).toBe('login');

  const other = await signedIn();
  other.auth.session.end();
  await other.auth.signIn('/console/');
  expect(new URL(other.went[0] ?? '').searchParams.has('prompt')).toBe(false);
});

test('SignOut_RevokesAndClears when Heimdall does not answer', async () => {
  const { auth, went } = await signedIn();
  server.use(http.post(at('/heimdall/revoke'), () => HttpResponse.error()));
  await auth.signOut();
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
  expect(auth.session.token()).toBeUndefined();
  expect(went).toHaveLength(1);
});

test('SignOut_RevokesAndClears the token of a renewal that is on its way', async () => {
  const { auth } = await signedIn();
  const renewing = renew();
  await auth.signOut();
  await renewing;
  expect(log.revoked).toEqual(['refresh-2']);
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
});

test('the remembered path is used only if it is a path of this console', async () => {
  for (const good of ['/console/', '/console/access/users?q=//x#y']) {
    expect(consolePath(good)).toBe(good);
  }
  for (const bad of [
    'https://evil.example/console/',
    '//evil.example/console/',
    `//${window.location.host}/console/models`,
    '/console/a\\b',
    'javascript:alert(1)',
    '/\\evil.example',
    '\\\\evil.example',
    '/console\\..\\x',
    '/console/%5c%5cevil.example',
    '/console/%2F%2Fevil.example',
    '/\t/evil.example',
    '/console/../heimdall/token',
    '/console/%2e%2e/heimdall',
    '/consolex',
    '/',
    '/console/callback?code=1',
    7,
    undefined,
  ]) {
    expect(consolePath(bad), String(bad)).toBe('/console/');
  }
});

test('a path kept over sign-in that was changed to another origin is not used', async () => {
  const went: string[] = [];
  await createAuth({ go: (url) => went.push(url), locks: undefined }).signIn('/console/');
  const to = new URL(went[0] ?? '');
  log.nonce = to.searchParams.get('nonce') ?? '';
  const key = `oidc.${state(to)}`;
  const kept = JSON.parse(window.sessionStorage.getItem(key) ?? '{}');
  window.sessionStorage.setItem(key, JSON.stringify({ ...kept, data: '//evil.example/x' }));
  window.history.replaceState(null, '', `/console/callback?code=c1&state=${state(to)}`);
  const auth = createAuth({ locks: undefined });
  await auth.start();
  expect(auth.state().status).toBe('member');
  expect(window.location.href).toBe(at('/console/'));
});

test('a callback that nothing asked for signs nobody in', async () => {
  window.history.replaceState(null, '', '/console/callback?code=c1&state=unknown');
  const auth = createAuth({ locks: undefined });
  await auth.start();
  expect(auth.state().status).toBe('loading');
  expect(log.issued).toEqual([]);
  expect(window.location.href).toBe(at('/console/'));
});

test('a renewal that fails at the start keeps the token and can be tried again', async () => {
  server.use(http.post(at('/heimdall/token'), () => HttpResponse.error(), { once: true }));
  const { auth } = await signedIn();
  expect(auth.state()).toMatchObject({ status: 'loading', error: { code: 'internal' } });
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBe('refresh-0');
  await auth.start();
  expect(auth.state().status).toBe('member');
});

/** The locks of one browser: a name is held until its holder lets it go. */
function browser(): Locks {
  const held = new Set<string>();
  const request = async (name: string, _o: unknown, run: (lock: object | null) => unknown) => {
    if (held.has(name)) return run(null);
    held.add(name);
    try {
      return await run({ name });
    } finally {
      held.delete(name);
    }
  };
  return { request } as unknown as Locks;
}

test('a duplicated tab does not use the copied refresh token', async () => {
  const locks = browser();
  await signedIn({ locks });
  expect(log.renewals).toEqual(['refresh-0']);
  // The copy has the same sessionStorage, and the first tab still holds its name.
  const copy = createAuth({ locks });
  await copy.start();
  expect(copy.state().status).toBe('signed_out');
  expect(log.renewals).toEqual(['refresh-0']);
  expect(log.revoked).toEqual([]);
});

test('a reload of the tab keeps the member signed in', async () => {
  const locks = browser();
  await signedIn({ locks });
  window.dispatchEvent(new Event('pagehide'));
  await new Promise((resolve) => setTimeout(resolve));
  const again = createAuth({ locks });
  await again.start();
  expect(again.state().status).toBe('member');
  expect(log.renewals).toEqual(['refresh-0', 'refresh-1']);
});

test('after sign-out a late answer brings no token back', async () => {
  const { auth } = await signedIn();
  await auth.signOut();
  await expect(renew()).rejects.toMatchObject({ code: 'invalid_grant' });
  server.use(http.get(at('/odin/v1/settings'), () => HttpResponse.json({})));
  await api('GET', '/odin/v1/settings');
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
});

test('while sign-out runs no renewal starts', async () => {
  const { auth } = await signedIn();
  const leaving = auth.signOut();
  await expect(renew()).rejects.toMatchObject({ code: 'invalid_grant' });
  await leaving;
  expect(log.renewals).toEqual(['refresh-0']);
  expect(log.revoked).toEqual(['refresh-1']);
});

/** The other tab: it comes back from Heimdall to the callback with nothing of this tab's sign-in. */
async function signInElsewhere(url: string) {
  const to = new URL(url);
  log.nonce = to.searchParams.get('nonce') ?? '';
  const heard = new BroadcastChannel('odin.signin');
  const taken = new Promise<void>((resolve) => {
    heard.onmessage = ({ data }) => data?.taken === state(to) && resolve();
  });
  heard.postMessage({ url: at(`/console/callback?code=c2&state=${state(to)}`) });
  await taken;
  heard.close();
}

function Page() {
  return (
    <>
      <Who />
      <textarea aria-label="note" />
    </>
  );
}

async function endedWithText(text: string) {
  const { auth, went } = await signInFrom('/console/');
  went.length = 0;
  render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider auth={auth}>
        <Page />
      </AuthProvider>
    </I18nextProvider>,
  );
  const field = await screen.findByRole('textbox', { name: 'note' });
  if (text) fireEvent.input(field, { target: { value: text } });
  act(() => auth.session.end());
  return { auth, went };
}

test('a session that ends over typed text keeps the page, and goes on after the sign-in', async () => {
  const { auth } = await endedWithText('half a sentence');
  const link = await screen.findByRole('link', { name: i18n.t('page.ended.again') });
  expect(link.getAttribute('target')).toBe('_blank');
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { hidden: true }).value).toBe(
    'half a sentence',
  );
  await act(() => signInElsewhere(link.getAttribute('href')!));
  await waitFor(() => expect(auth.state().status).toBe('member'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('half a sentence');
});

test('another person who signs in does not get the page', async () => {
  await endedWithText('half a sentence');
  const link = await screen.findByRole('link', { name: i18n.t('page.ended.again') });
  log.sub = 'usr_other';
  await act(() => signInElsewhere(link.getAttribute('href')!));
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.ended.other'));
  expect(screen.queryByRole('textbox', { hidden: true })).toBeNull();
});

test('without typed text the page is left as before', async () => {
  const { went } = await endedWithText('');
  await waitFor(() => expect(went).toHaveLength(1));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a sign-in that fails in the other tab says why and readies the next one', async () => {
  const { auth } = await endedWithText('half a sentence');
  const link = () => screen.findByRole('link', { name: i18n.t('page.ended.again') });
  const first = (await link()).getAttribute('href')!;
  server.use(http.post(at('/heimdall/token'), () => HttpResponse.error()));
  const heard = new BroadcastChannel('odin.signin');
  const to = new URL(first);
  const word = new Promise<string>((resolve) => {
    heard.onmessage = ({ data }) => {
      if (data?.failed) resolve('failed');
      if (data?.taken) resolve('taken');
    };
  });
  heard.postMessage({ url: at(`/console/callback?code=c2&state=${state(to)}`) });
  await act(async () => expect(await word).toBe('failed'));
  heard.close();
  expect((await screen.findByRole('alert')).textContent).toContain(i18n.t('page.ended.failed'));
  await waitFor(async () => expect((await link()).getAttribute('href')).not.toBe(first));
  server.resetHandlers();
  await act(async () => signInElsewhere((await link()).getAttribute('href')!));
  await waitFor(() => expect(auth.state().status).toBe('member'));
});

test('the way back to the notice stays in reach over an open dialog, which asks nothing', async () => {
  const { auth } = await signInFrom('/console/');
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider auth={auth}>
        <DialogWords value={{ text: 'not saved', stay: 'stay', leave: 'leave' }}>
          <Dialog open title="New key" onOpenChange={() => {}}>
            <textarea aria-label="note" />
          </Dialog>
        </DialogWords>
      </AuthProvider>
    </I18nextProvider>,
  );
  await user.type(await screen.findByRole('textbox', { name: 'note' }), 'half');
  act(() => auth.session.end());
  const notice = await screen.findByRole('dialog', { name: i18n.t('page.ended.title') });
  await user.click(within(notice).getByRole('button', { name: i18n.t('common.close') }));
  expect(screen.queryByText('not saved')).toBeNull();
  await user.click(screen.getByRole('button', { name: i18n.t('page.ended.title') }));
  const again = await screen.findByRole('dialog', { name: i18n.t('page.ended.title') });
  // The notice is on top, so Escape is its own.
  await user.keyboard('{Escape}');
  await waitFor(() => expect(again.isConnected && again.contains(document.activeElement)).toBe(false));
  expect(screen.queryByText('not saved')).toBeNull();
  // Put away, it takes no Escape: the form below has it, and asks.
  screen.getByRole('textbox', { name: 'note' }).focus();
  await user.keyboard('{Escape}');
  expect(await screen.findByText('not saved')).toBeTruthy();
});
