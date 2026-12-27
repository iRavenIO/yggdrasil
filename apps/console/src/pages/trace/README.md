# The page of a trace

`/traces/{id}`: the spans of one trace as a tree with their bars in time, the chosen span in tabs, a sentence and the path of the call on top.

## Files

- `Trace.tsx`: the page. Checks the id, reads the trace, shows the summary, the tree, the panel and the sums.
- `Summary.tsx`, `sentence.ts`, `path.ts`: the sentence and the five stations. The rules stand in `sentence.ts`.
- `SpanPanel.tsx`: the tabs Conversation, Route, Numbers, Scores and Raw.
- `content.ts`: why a span has no content: facts only, left out for size, ended, or none.
- `Trace.test.tsx`: the page against a fake Saga.

## Test

```
npx vitest run apps/console/src/pages/trace
```

## Depends on

`api/hooks/saga.ts`, the trace components of `@iraven/odin-ui`, `locales/en.json`. `router.tsx` loads the page.

## Rules

- A trace is hostile input. All of it is shown as text. No Markdown view.
- Without `saga.content.read` the content fields are removed when the answer arrives, so no tab can read them and no media route is called.
- When content was not kept (`cut`), the page says which side and why.
- A ticket is asked through `mediaTicket`, given to the element, and kept in no cache or storage. Only an address of that very file is accepted.
- An outside address is a link for `http` and `https` only, and is never loaded by itself.

## Not finished

- A picture or sound held in the body as plain base64 (Anthropic `source.data`, Chat `input_audio.data`) is named and not shown, because the gateway lifts only `data:` addresses.
- A PDF is saved as a file and not opened, so that its ticket stays out of the address bar.
