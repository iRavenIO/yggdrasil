# Access pages

Who may use the installation and how they sign in.

| File                          | Address                                    | What it does                                                                                        |
| ----------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `Users.tsx`                   | `/console/users`, `/console/users/:id`     | accounts: list, filters, one user with profile, sessions and keys; make, activate, take access away |
| `Groups.tsx`                  | `/console/groups`, `/console/groups/:id`   | groups, their members and what uses them                                                            |
| `Members.tsx`                 | `/console/members`                         | members and their roles, invitations, removal, transfer of ownership                                |
| `Keys.tsx`                    | `/console/keys`, `/console/keys/:id`       | keys for programs: make, revoke, filter by maker                                                    |
| `Clients.tsx`                 | `/console/clients`, `/console/clients/:id` | applications that sign users in, their addresses and secrets                                        |
| `SignIn.tsx`, `Providers.tsx` | `/console/signin`                          | ways to sign in, outside providers, registration policy, token attribute names                      |
| `revoke.tsx`                  |                                            | the keys a person made, chosen in the step that lowers, removes or deletes                          |
| `TakeAway.tsx`, `keyCalls.ts` |                                            | the ways of taking access away, what each stops and keeps, and the calls of each key today          |
| `addresses.ts`                |                                            | redirect addresses and origins, judged as Heimdall judges them                                      |
| `common.tsx`, `useAct.ts`     |                                            | `When`, `Failure`, and one write at a time                                                          |

Each page has its test beside it.

## Permissions

`router.tsx` asks `heimdall.users.read`, `heimdall.members.read`, `heimdall.keys.read` and `heimdall.config.read`. Writing keys needs `heimdall.keys.write`; the sign-in settings need `odin.settings.write`, and a setting that only the owner writes is read only for others.

## Rules

- A new key is shown once (`SecretOnce`) and is kept nowhere after.
- Two presses make one key.
- Only deleting, which cannot be undone, asks for the address. A button that revokes keys too says how many. Before each way, the page says what stops, how fast and what stays, and names the keys that were used today.
- A suspension is undone from the message after it; revoked keys stay revoked.
- Nobody changes their own role. The owner's role moves only by the transfer.
- The last way to sign in cannot be switched off.
- A settings write sends the version it was made from; a stale one is read again.
- A secret of a client or provider and a password are sent or shown once and are not put in the state of the page, the cache of queries or the address.
- A role is not lowered, and nobody is suspended, removed or deleted, while the keys they made cannot be read. Chosen beforehand are those that act for users and those with a `heimdall.` scope.
- A client's scopes are shown in words; `openid` is always on.
- The owner and oneself are not offered suspend or delete; first-party and tool clients are read only.
- Text of a user is shown as text, isolated in its direction; nothing of it is loaded.
- The text searched for users stays in the memory of the page: it is often an address or a name, and the address of a page is kept in the history and passed on.

## Depends on

[@iraven/odin-ui](../../../../../packages/ui/README.md), `../../api/hooks`, `../../auth`, `../../shell`.

## Test

`npx vitest run apps/console/src/pages/access`
