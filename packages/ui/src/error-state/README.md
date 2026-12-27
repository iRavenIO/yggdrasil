# ErrorState

What a part of a page shows when it could not load: the message, the error code, the request id and a retry. For a standing warning take [Banner](../banner/README.md).

```tsx
import { ErrorState } from '@iraven/odin-ui';

export const Example = () => (
  <ErrorState
    error={{ code: 'internal', message: 'The service did not answer.', requestId: 'rqs_1' }}
    onRetry={() => {}}
  />
);
```

- It has the role `alert`.
- With a `requestId` there is a button that copies it.
- `retrying` shows the spinner on the retry button.
- Words: `labels.title`, `code`, `requestId`, `copy`, `copied`, `copyFailed`, `retry`, `kept` (what was not lost). `error.message` comes from the caller.

Used by: `Root.tsx`, `auth/AuthProvider.tsx`, `shell/states.tsx`, pages of `installer`, `trace` and `traces`, `DataTable` and the charts.

Test: `npx vitest run packages/ui/src/error-state/`.

Rules that hold for all components: [packages/ui](../../README.md).
