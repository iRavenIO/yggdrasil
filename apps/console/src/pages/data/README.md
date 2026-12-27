# Data

The space of one user, shared spaces, and the files in them.

## Files

- `Space.tsx`: one user's space: its numbers, the warning before a look, the request to the user, and why a space is closed.
- `Shared.tsx`, `SharedForm.tsx`: the shared spaces: list, make, change, remove.
- `Numbers.tsx`: how much a space holds.
- `Files.tsx`: the list of files, folders, filters, the trash, and where the member is.
- `File.tsx`: one file: its facts, versions, move, trash. `Download.tsx`, `NewNote.tsx`, `PathForm.tsx` belong to it.
- `Note.tsx`, `Preview.tsx`, `text.ts`: the text of a file, the editor of a note and its preview.
- `Tables.tsx`, `Cell.tsx`, `Statement.tsx`: the tables of a file, one value, and a statement in SQL.
- `Spaces.tsx`: the users' spaces by size. `FileById.tsx`: the facts of one file by its id.
- `Templates.tsx`, `Template.tsx`, `templates/`: the templates of spaces and their versions.
- `SafeDesign.tsx`, `safe/`: the sections of the portal's safe.
- `look.ts`: what was read of a space, and the only way to read more of it. `lists.ts`: the first page of a list, and one page more. `ReadAt.tsx`: when something was read.
- `why.tsx`: the words of a refusal. `names.ts`: names made safe to show.

## Rules

- Nothing of a user's content is asked for before the press "Open the files". Every look is recorded, so each request takes a press of its own.
- Every read of a file, a list or a table goes through `look.ts`, never through a query of React Query: a cache asks again when it wants to. What was read stays until the look at the space ends, with the time it was read. What is not there is "not read", with a button. `walk.test.tsx` counts the requests.
- A path, a statement and a text are in no address, no history and no storage of the browser. They are dropped when the look ends.
- Every name goes through `names.ts` before it is shown. A list or a table is keyed by an id or by a place, never by a name.
- What a file holds is never markup, a link or a picture. A download has no type that a browser opens.
- A write sends the version it was made from.

## Test

```
npx vitest run apps/console/src/pages/data
```

`e2e/data.spec.ts` uses the pages in a browser.
