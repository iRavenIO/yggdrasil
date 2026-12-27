# First call

`/start`: a key, a call, its trace.

- `Start.tsx`: the page and the frame of a step. `KeyStep.tsx`, `CallStep.tsx`, `TraceStep.tsx`: the steps.
- `queries.ts`: what the servers say of each step, and the call itself. A call goes on when the page is left.
- `cost.ts`: the routes a call would take and the most it can cost. It uses `../models/choose.ts`.
- `press.ts`: one action of the member is one press. `mark.ts`: the time of the last call, for a reload.
- `code.ts`: the call in curl, Python and TypeScript. The code never holds the key.

A key that is being made and a call that is on its way are known by their mutation, so coming back does not offer them again.

Rules: a step is done when a server says so. The text of a key stays in `KeyStep` until its dialog closes. Nothing is offered while it is not known.

Test: `npx vitest run apps/console/src/pages/start`.
