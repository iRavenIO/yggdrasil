// Sign-in with oidc-client-ts. The access token lives in memory
// only. sessionStorage holds the refresh token and, between the redirect and the callback, the
// state of the sign-in with its code verifier. Nothing is written to localStorage.

import {
  ErrorResponse,
  InMemoryWebStorage,
  OidcClient,
  UserManager,
  WebStorageStateStore,
} from 'oidc-client-ts';
import type { StateStore, User } from 'oidc-client-ts';

import { ApiError, connect, isRenewing, noRenewal, renew } from '../api/client';
import type { Session } from '../api/client';
import { claimTab } from './tab';
import type { Locks } from './tab';

export const REFRESH_KEY = 'odin.refresh';
const CALLBACK = '/console/callback';
const HOME = '/console/';
/** Where a sign-in that another tab began is handed back to it. Only pages of this origin hear it. */
const HANDOVER = 'odin.signin';

export interface Identity {
  id: string;
  name: string;
  email: string;
  role: string;
  /** What a manager may do. Empty for every other role. */
  rights: readonly string[];
}

export type AuthState =
  | { status: 'loading'; error?: ApiError }
  | { status: 'signed_out' }
  | { status: 'not_member' }
  /** This tab only finished a sign-in that another tab waits for. */
  | { status: 'handed_over' }
  | { status: 'member'; member: Identity };

/** The path if it is one of this console, else its first page. */
export function consolePath(path: unknown, origin = window.location.origin): string {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return HOME;
  // A browser reads a backslash as a slash and drops tabs and line ends.
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return HOME;
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith(HOME)) return HOME;
  if (/%5c|%2f/i.test(url.pathname) || url.pathname === CALLBACK) return HOME;
  return url.pathname + url.search + url.hash;
}

function claims(token: string): Record<string, unknown> {
  try {
    const part = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(part), (c) => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export interface AuthOptions {
  /** Leaves the page for another address. */
  go?: (url: string) => void;
  locks?: Locks | undefined;
}

export function createAuth({
  go = (url: string) => window.location.assign(url),
  locks = globalThis.navigator?.locks,
}: AuthOptions = {}) {
  const origin = window.location.origin;
  const storage = window.sessionStorage;
  const authority = `${origin}/heimdall`;

  let access: { value: string; expiresAt: number } | undefined;
  let identity: Identity | undefined;
  /** Who was here, kept when the session ends. */
  let last = '';
  let capture: ((url: string) => void) | undefined;
  let state: AuthState = { status: 'loading' };
  let ended = false;
  let leaving = false;
  let ask = false;
  /** A change waits for a proof of who is here. The page stays meanwhile, also if the session ends. */
  let proving = false;
  let inFlight: Promise<unknown> = Promise.resolve();
  let starting: Promise<void> | undefined;
  let signingIn: Promise<void> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: AuthState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  // Of all that the library would keep about a user, only the refresh token is written.
  const userStore: StateStore = {
    set: async (_key, value) => {
      const token = text((JSON.parse(value) as { refresh_token?: unknown }).refresh_token);
      if (token && !ended) storage.setItem(REFRESH_KEY, token);
      else storage.removeItem(REFRESH_KEY);
    },
    get: async () => {
      const token = storage.getItem(REFRESH_KEY);
      return token ? JSON.stringify({ refresh_token: token }) : null;
    },
    remove: async () => {
      storage.removeItem(REFRESH_KEY);
      return null;
    },
    getAllKeys: async () => [],
  };

  const client = {
    authority,
    // Given here, so that nothing is fetched before the first redirect.
    metadata: {
      issuer: authority,
      authorization_endpoint: `${authority}/authorize`,
      token_endpoint: `${authority}/token`,
      revocation_endpoint: `${authority}/revoke`,
    },
    client_id: 'cli_yggdrasil',
    redirect_uri: origin + CALLBACK,
    response_type: 'code',
    scope: 'openid profile email offline_access',
  };
  const manager = new UserManager(
    {
      ...client,
      post_logout_redirect_uri: origin + HOME,
      automaticSilentRenew: false,
      userStore,
      // Its default is localStorage.
      stateStore: new WebStorageStateStore({ store: storage }),
      // A request given up too early may already have used the token.
      silentRequestTimeoutInSeconds: 30,
      requestTimeoutInSeconds: 30,
    },
    {
      prepare: async () => ({
        navigate: async ({ url }) => {
          if (capture) capture(url);
          else go(url);
          return { url };
        },
        close: () => {},
      }),
      callback: async () => {},
    },
  );

  // For a proof: neither its state nor what comes back is written anywhere before it is known whose it is.
  const prover = new OidcClient({
    ...client,
    stateStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    requestTimeoutInSeconds: 30,
  });

  const end = (refused = false) => {
    ended = true;
    ask ||= refused;
    access = undefined;
    last = identity?.id ?? last;
    identity = undefined;
    storage.removeItem(REFRESH_KEY);
    if (!leaving && !proving) set({ status: 'signed_out' });
  };

  const adopt = (user: Pick<User, 'access_token' | 'expires_in' | 'profile'>) => {
    if (ended) return;
    const value = user.access_token;
    const { sub, role, rights } = claims(value);
    access = { value, expiresAt: Date.now() + (user.expires_in ?? 0) * 1000 };
    // A renewal brings no identity token, so the name and the address are those of the sign-in.
    const before = identity?.id === sub ? identity : undefined;
    identity = {
      id: text(sub),
      name: text(user.profile?.name) || (before?.name ?? ''),
      email: text(user.profile?.email) || (before?.email ?? ''),
      role: text(role),
      rights: Array.isArray(rights) ? rights.filter((one) => typeof one === 'string') : [],
    };
    if (leaving) return;
    set(identity.role ? { status: 'member', member: identity } : { status: 'not_member' });
  };

  // The library's errors can hold the request, and with it the refresh token. None leaves here.
  const translate = (error: unknown): ApiError => {
    if (error instanceof ApiError) return error;
    if (error instanceof ErrorResponse) {
      const code: unknown = error.error;
      if (code === 'invalid_grant') {
        return new ApiError(401, 'invalid_grant', 'The session has ended.');
      }
      // The usual form, made before the route is reached (rate limit).
      const usual = code as { code?: unknown; message?: unknown; request_id?: unknown } | null;
      if (typeof usual?.code === 'string') {
        return new ApiError(0, usual.code, text(usual.message), text(usual.request_id));
      }
    }
    return new ApiError(0, 'internal', 'Heimdall did not answer.');
  };

  const refresh = async () => {
    if (leaving || ended || !storage.getItem(REFRESH_KEY)) {
      throw new ApiError(401, 'invalid_grant', 'The session has ended.');
    }
    const work = (async () => {
      try {
        const user = await manager.signinSilent();
        if (!user) throw new ApiError(401, 'invalid_grant', 'The session has ended.');
        adopt(user);
      } catch (error) {
        throw translate(error);
      }
    })();
    inFlight = work.catch(() => {});
    return work;
  };

  const session: Session = { token: () => access, refresh, end };
  connect(session);

  /** True where the sign-in was not begun here and the tab that began it has taken it. */
  const handOver = async (url: string) => {
    const id = new URL(url).searchParams.get('state');
    if (!id || storage.getItem(`oidc.${id}`) !== null || !globalThis.BroadcastChannel)
      return 'mine';
    const channel = new BroadcastChannel(HANDOVER);
    try {
      return await new Promise<'mine' | 'taken' | 'failed'>((resolve) => {
        let late = window.setTimeout(() => resolve('mine'), 3000);
        channel.onmessage = ({ data }) => {
          const word = data?.taken === id ? 'taken' : data?.failed === id ? 'failed' : undefined;
          if (!word && data?.heard !== id) return;
          window.clearTimeout(late);
          if (word) return resolve(word);
          // The exchange may take as long as a request to Heimdall may.
          late = window.setTimeout(() => resolve('failed'), 35_000);
        };
        channel.postMessage({ url });
      });
    } finally {
      channel.close();
    }
  };

  /**
   * Waits for the sign-in with this state, which ends in another window. Only pages of this origin are
   * heard, and of those only the callback of the sign-in that began here. It is heard once.
   */
  const awaitCallback = (
    wanted: string | null,
    finish: (callback: string, answer: (word: 'taken' | 'failed') => void) => void,
  ) => {
    const channel = new BroadcastChannel(HANDOVER);
    let isClosed = false;
    const close = () => {
      isClosed = true;
      channel.close();
    };
    channel.onmessage = ({ data, origin: from }) => {
      // The channel belongs to one origin. A browser also says which; Node, in the tests, does not.
      if (from && from !== origin) return;
      const callback = typeof data?.url === 'string' ? data.url : '';
      if (!wanted || !URL.canParse(callback)) return;
      const to = new URL(callback);
      if (to.origin !== origin || to.pathname !== CALLBACK) return;
      if (to.searchParams.get('state') !== wanted) return;
      // At once, so that the other window waits; how it ended is said after the exchange.
      channel.postMessage({ heard: wanted });
      channel.onmessage = null;
      finish(callback, (word) => {
        // Nobody waits any more, and a closed channel takes no message.
        if (isClosed) return;
        channel.postMessage({ [word]: wanted });
        close();
      });
    };
    return close;
  };

  /**
   * Readies a sign-in in another tab, so that this page stays as it is. Gives the address to open
   * there, and tells later who signed in: the same person, whose session this tab then has, or
   * another, who gets it only when the page has been left.
   */
  const again = async (heard: (who: 'same' | 'other' | 'refused', why?: ApiError) => void) => {
    let url = '';
    capture = (made) => (url = made);
    try {
      await manager.signinRedirect({
        state: consolePath(window.location.pathname + window.location.search),
        ...(ask && { prompt: 'login' }),
      });
    } finally {
      capture = undefined;
    }
    const wanted = new URL(url).searchParams.get('state');
    const stop = awaitCallback(wanted, (callback, answer) => {
      ended = false;
      void manager
        .signinRedirectCallback(callback)
        .then((user) => {
          const { sub, role } = claims(user.access_token);
          if (sub === last && !role) {
            ended = true;
            answer('failed');
            return heard('refused');
          }
          answer('taken');
          if (sub !== last) return heard('other');
          adopt(user);
          heard('same');
        })
        .catch((error) => {
          ended = true;
          answer('failed');
          heard('refused', translate(error));
        });
    });
    return { url, stop };
  };

  /** Ends a session that nobody here is to have. Whether Heimdall answers changes nothing. */
  const discard = (token: string | undefined) => {
    if (!token) return;
    const body = new URLSearchParams({ token, client_id: client.client_id });
    void fetch(`${authority}/revoke`, { method: 'POST', body }).catch(() => {});
  };

  /** Keeps the page while a change waits for a proof. Returns how to end that. */
  const hold = () => {
    proving = true;
    return () => {
      proving = false;
      if (ended && !leaving) set({ status: 'signed_out' });
    };
  };

  /**
   * Readies a new sign-in, with the credentials again, in a window of its own. This tab takes the new
   * session only when `who` came back. Whatever else comes back is ended and changes nothing here.
   */
  const prove = async (
    who: string,
    heard: (outcome: 'same' | 'other' | 'refused', why?: ApiError) => void,
  ) => {
    const { url } = await prover.createSigninRequest({ prompt: 'login' });
    let stopped = false;
    const exchange = async (callback: string) => {
      const user = await prover.processSigninResponse(callback);
      // A renewal on its way would write its older token over the new one, or end the new session.
      // Between the last look and taking the new session nothing may wait: one could begin there.
      while (isRenewing()) await noRenewal();
      const { sub, role } = claims(user.access_token);
      const outcome = sub !== who ? 'other' : role ? 'same' : 'refused';
      if (outcome !== 'same' || stopped || leaving) {
        discard(user.refresh_token);
        return outcome === 'same' ? 'refused' : outcome;
      }
      ended = false;
      if (user.refresh_token) storage.setItem(REFRESH_KEY, user.refresh_token);
      adopt(user);
      return outcome;
    };
    const close = awaitCallback(new URL(url).searchParams.get('state'), (callback, answer) => {
      exchange(callback).then(
        (outcome) => {
          answer(outcome === 'same' ? 'taken' : 'failed');
          if (!stopped) heard(outcome);
        },
        (error) => {
          answer('failed');
          if (!stopped) heard('refused', translate(error));
        },
      );
    });
    return {
      url,
      stop: () => {
        stopped = true;
        close();
      },
    };
  };

  const begin = async () => {
    set({ status: 'loading' });
    try {
      await claimTab(storage, locks, () => storage.removeItem(REFRESH_KEY));
      if (window.location.pathname === CALLBACK) {
        const callback = window.location.href;
        window.history.replaceState(null, '', HOME);
        const handed = await handOver(callback);
        if (handed === 'taken') return set({ status: 'handed_over' });
        if (handed === 'failed') {
          throw new ApiError(0, 'internal', 'The sign-in failed. The first tab says why.');
        }
        ended = false;
        const user = await manager.signinRedirectCallback(callback);
        window.history.replaceState(null, '', consolePath(user.state));
        adopt(user);
      } else if (storage.getItem(REFRESH_KEY)) {
        await renew();
      } else {
        set({ status: 'signed_out' });
      }
    } catch (error) {
      // invalid_grant at a renewal has ended the session already.
      if (ended) return;
      starting = undefined;
      set({ status: 'loading', error: translate(error) });
    }
  };

  return {
    session,
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Finds out who is here. Safe to call more than once; after a failure it tries again. */
    start: () => (starting ??= begin()),
    signIn: (path: string) =>
      (signingIn ??= manager
        .signinRedirect({
          state: consolePath(path),
          // Heimdall's own cookie would bring the member back at once, to be refused again without end.
          ...(ask && { prompt: 'login' }),
        })
        .catch((error) => {
          signingIn = undefined;
          set({ status: 'loading', error: translate(error) });
        })),
    again,
    hold,
    prove,
    signOut: async () => {
      leaving = true;
      set({ status: 'loading' });
      // A renewal on its way brings the token that has to be revoked.
      await inFlight;
      try {
        await manager.revokeTokens(['refresh_token']);
      } catch {
        // The tab is cleared whether or not Heimdall answers.
      }
      end();
      // Heimdall's own cookie has to go too, or the console's first page would sign the member in again.
      const out = new URL(`${authority}/logout`);
      out.searchParams.set('client_id', manager.settings.client_id);
      out.searchParams.set('post_logout_redirect_uri', origin + HOME);
      go(out.href);
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;
