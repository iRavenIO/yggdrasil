import { MutationCache, QueryClient } from '@tanstack/react-query';

import { writeFailed } from '../shell/write-failed';

// The client of the API retries once after a 401. Nothing else repeats a request by itself.
export function createQueryClient(): QueryClient {
  return new QueryClient({
    // A write that fails is told. One whose form shows the failure itself sets meta.quiet.
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.['quiet']) writeFailed(error);
      },
    }),
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}
