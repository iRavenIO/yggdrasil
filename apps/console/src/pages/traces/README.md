# Traces, sessions and live

`/traces`, `/sessions`, `/sessions/{id}` and `/live`.

## Files

- `Traces.tsx`, `Sessions.tsx`, `Live.tsx`: the pages.
- `filter.ts`: the filter in the address, its rules, and the filter of a saved view. `Filters.tsx`: the bar.
- `Words.tsx`: the search of the content and what it found.
- `Views.tsx`: saved views. `TraceTable.tsx`: the table of traces. `common.ts`: links and times.
- `SessionConversation.tsx`: a session as one conversation. `continuation.ts`: which turns of a call are new. It uses the content parts of `../trace`.
- `follow.ts`: follows the live stream and connects again. `sse.ts`: reads its events.
- `traces.test.tsx`, `live.test.tsx`, `follow.test.ts`, `session.test.tsx`: tests.

## Test

```
npx vitest run apps/console/src/pages/traces
```

## Depends on

`api/hooks/saga.ts`, `apiStream` of `api/client.ts`, `FilterBar`, `DataTable`, `SavedViews` and `useWindow` of `@iraven/odin-ui`. `router.tsx` loads the pages.

## Rules

- The address holds the filter with the names the service uses. A wrong value or an unknown name is shown and not sent.
- Names, tags and saved views are other people's text. Only known fields of a saved filter are read.
- The live stream sends the token in a header. It stops at 401 after a new token, 403 and 400, and otherwise connects again with waits from 1 to 30 seconds.
- A span that comes again on the live stream has one row, the later one.
- The picker of days sends the first moment of the first day and the first moment after the last, in the zone of the browser. How long a range may be is a setting of Saga; when it refuses, the page says to choose fewer days.
- A list in the address shows each value once, and 101 at most.
- A line or event over 64 KiB is dropped. At most 500 rows are shown and 500 wait.
- Live rows do not move while paused, or while the focus, the pointer or the scroll position is in the list.

## A session as one conversation

`/sessions/{id}?view=conversation`. Each trace gives its last model call. Of its input only the turns after those already shown are written; when the input does not continue them, all of it is shown with a line saying a new conversation begins. A turn too large to compare counts as different.

Bounds: 100 traces, 16,000,000 characters of input and output kept, 3 requests at once. A trace is asked when its part is within one view, and so are those before it. Only the last call of an answer is kept, in no cache. Without `saga.content.read` no trace is asked.

## Not finished

- A saved view's words (`q`) are not used. The view says so.
- A saved view cannot be changed: Saga has no route for that.
- Not tried in a real browser or against a running Saga.

## The row above a list

- One field for a name or an id, "Refused only" (calls), the days, and "Filters". `Filters.tsx` draws it, `Tools.tsx` holds the parts.
- Behind "Filters": the ready views with their counts, the words in questions and answers, and every other filter. The active ones stand as marks under the row.
- The words in questions and answers are never in the address.
- At the end of the row: saved views, and the choice of columns. Path, session, spans and scores are off until chosen; the browser remembers it under `odin.traces.columns`.
- `Outcome.tsx` says how a call went: Answered, Second model (more than one try), Failed, Refused. The page of a trace says the same.
