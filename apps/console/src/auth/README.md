# Sign-in

Signs a member in to the console through Heimdall, with OpenID Connect and PKCE, using `oidc-client-ts`. The client id is `cli_yggdrasil`.

- `oidc.ts`: `createAuth()`. Sign-in, the callback at `/console/callback`, renewal, sign-out. `consolePath` accepts only a path of the console to return to.
- `tab.ts`: a duplicated tab copies `sessionStorage`. A lock per tab makes the copy drop the copied token.
- `AuthProvider.tsx`: shows the page only to a member; else loading, the error with a retry, or "not a member" with a link to the portal at `/`.
- `useMember.ts`: `useMember()` gives the member and `can(permission)`; `useSignOut()`, `useSignInAgain()`.
- `auth.test.tsx`: tests against the fake server of [test](../test/README.md).

## Use

Inside `AuthProvider`:

```tsx
import { useMember } from './useMember';

export function MayWrite() {
  const member = useMember();
  return <p>{member.can('heimdall.keys.write') ? 'Yes' : 'No'}</p>;
}
```

## Rules

- The access token stays in memory. `sessionStorage` holds only the refresh token, the tab's name and, during a redirect, the state of the sign-in. Nothing goes to `localStorage`.
- Errors of the library do not leave `oidc.ts`, because they can hold the refresh token.
- A refresh token works once, so only one renewal runs at a time (`../api/client.ts`).

## Used by

`main.tsx`, `Root.tsx`, the shell, the pages and the installer. It depends on `../api` for the client and `../permissions.ts`.

## Test

`npx vitest run apps/console/src/auth`
