# Sign-in

Signs a member in to the console through Heimdall, with OpenID Connect and PKCE, using `oidc-client-ts`. The client id is `cli_yggdrasil`.

- `oidc.ts`: `createAuth()`. Sign-in, the callback at `/console/callback`, renewal, sign-out. `consolePath` accepts only a path of the console to return to.
- `tab.ts`: a duplicated tab copies `sessionStorage`. A lock per tab makes the copy drop the copied token.
- `AuthProvider.tsx`: shows the page only to a member; else loading, the error with a retry, or "not a member" with a link to the portal at `/`.
- `useMember.ts`: `useMember()` gives the member and `can(permission)`; `useSignOut()`.
- `Proof.tsx`: the dialog that asks for a proof of who is here, when Odin or Heimdall refuses a write with `sign_in_again`. `useProof.ts`: how a page sends such a write.
- `proof.test.tsx`: its tests, against stand-ins for Heimdall and Odin.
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

A write that Odin may refuse without a recent proof goes through `useProof`. It says in words what it sends, and a secret only as "a new value":

```tsx
const prove = useProof();
await prove([{ label: 'Bucket', value: 'odin' }], () => api('PUT', path, { body }));
```

The page keeps its form as it was drawn until that call ends. A refusal comes back as from any write.

## Rules

- The password of a proof goes from its field to `/heimdall/v1/me/proof` of this origin, never to an address from an answer. It is in no state, storage or error. The field is emptied after the answer.
- Nobody is asked for a password without being told whose it is and what is sent.
- A sign-in for a proof keeps its state in memory only. This tab takes the session only when the same person came back; any other one is revoked.
- The write is sent once more, and nobody is asked a second time by itself.
- The access token stays in memory. `sessionStorage` holds only the refresh token, the tab's name and, during a redirect, the state of the sign-in. Nothing goes to `localStorage`.
- Errors of the library do not leave `oidc.ts`, because they can hold the refresh token.
- A refresh token works once, so only one renewal runs at a time (`../api/client.ts`).

## Used by

`main.tsx`, `Root.tsx`, the shell, the pages and the installer. It depends on `../api` for the client and `../permissions.ts`.

## Test

`npx vitest run apps/console/src/auth`
