# Hooks of the API

Each file wraps the routes of one product in React Query hooks, for the pages of the console. The types come from `../generated`, never written by hand. The client is `../client.ts`.

## Files

- `accounts.ts`: users, groups, clients and outside providers of Heimdall.
- `heimdall.ts`: other routes of Heimdall.
- `huginn.ts`: routes of Huginn: the catalogue, usage, ceilings, limits.
- `install.ts`: the routes of the installer.
- `muninn.ts`: the numbers of a space, its files and tables, and shared spaces. Tested by `pages/data`.
- `odin.ts`: routes of Odin. `odin.test.tsx` tests it.
- `quality.ts`: scores, review, prompts, datasets, judges and experiments of Saga.
- `saga.ts`: traces, sessions, saved views, and the ticket of a media file. Tested by `pages/trace` and `pages/traces`.
- `templates.ts`: the templates of spaces and their versions, of Muninn.

## Test

```
npx vitest run apps/console/src/api apps/console/src/pages/trace
```

## Rules

- A lint rule forbids `as` on an answer.
- A content field that the member may not read is removed before it is cached.
- A media ticket is never a query: it must not stay in a cache.
- A look at a user's space is recorded. It is a plain function, never a query: `pages/data/look.ts` calls it after a press.

## Not finished

The types of `quality.ts` and `templates.ts` are written by hand. The generated ones should take their place.
