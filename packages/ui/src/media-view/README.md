# MediaView

A picture, sound, film or PDF of a reference `odin-media://<sha256>/<type>`.

- `reference.ts`: reads a reference; only the kept types.
- `MediaView.tsx`: asks `ticket(reference)` for an address when a picture is in view or the person asks to play. After a failure it asks once more, and a player goes back to where it stood.
- `MediaView.test.tsx`, `MediaView.stories.tsx`.

A ticket stays in the element: not in a log, the address bar or storage. A PDF is saved as a file for that reason. Test: `npx vitest run packages/ui/src/media-view`. Not tried in a real browser.
