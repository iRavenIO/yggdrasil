// A fake Heimdall and fake products, answered by msw, and a sign-in that runs against them.
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

import { createAuth, REFRESH_KEY } from '../auth/oidc';
import type { AuthOptions } from '../auth/oidc';

export const at = (path: string) => `${window.location.origin}${path}`;

const part = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const jwt = (claims: object) => `${part({ alg: 'ES256' })}.${part(claims)}.sig`;

export function heimdall() {
  const log = {
    renewals: [] as string[],
    revoked: [] as string[],
    issued: [] as string[],
    role: 'admin' as string | undefined,
    rights: undefined as string[] | undefined,
    sub: 'usr_1',
    /** Further claims of the access tokens from now on. */
    claims: {} as Record<string, unknown>,
    expiresIn: 600,
    nonce: '',
    next: 1,
  };
  const tokens = () => {
    const n = log.next++;
    const access = jwt({ sub: log.sub, role: log.role, rights: log.rights, n, ...log.claims });
    log.issued.push(access);
    return {
      access_token: access,
      token_type: 'Bearer',
      expires_in: log.expiresIn,
      refresh_token: `refresh-${n}`,
    };
  };
  const server = setupServer(
    http.post(at('/heimdall/token'), async ({ request }) => {
      const form = new URLSearchParams(await request.text());
      if (form.get('grant_type') === 'refresh_token') {
        log.renewals.push(form.get('refresh_token') ?? '');
        return HttpResponse.json(tokens());
      }
      const id = { iss: at('/heimdall'), sub: log.sub, aud: 'cli_yggdrasil', nonce: log.nonce };
      const times = { iat: 1, exp: 4102444800, name: 'Ada', email: 'ada@example.com' };
      return HttpResponse.json({ ...tokens(), id_token: jwt({ ...id, ...times }) });
    }),
    http.post(at('/heimdall/revoke'), async ({ request }) => {
      log.revoked.push(new URLSearchParams(await request.text()).get('token') ?? '');
      return new HttpResponse(null, { status: 200 });
    }),
  );
  return { server, log };
}

export const denied = (code = 'invalid_token') =>
  HttpResponse.json({ error: { code, message: 'no', request_id: 'rqs_1' } }, { status: 401 });

/** A tab that already holds a refresh token, as after a reload. */
export async function signedIn(options: AuthOptions = {}) {
  window.sessionStorage.setItem(REFRESH_KEY, 'refresh-0');
  const went: string[] = [];
  const auth = createAuth({ go: (url) => went.push(url), locks: undefined, ...options });
  await auth.start();
  return { auth, went };
}
