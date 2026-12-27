// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { i18n } from '../../i18n';
import { at, heimdall, signedIn } from '../../test/fake';
import { errorText } from '../errors';
import { createQueryClient } from '../query';
import { useDeleteSetting, usePutSetting, useSettings } from './odin';

const { server } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

test('a write asks the route and reads the list again', async () => {
  const seen: string[] = [];
  server.use(
    http.all(at('/odin/v1/settings*'), ({ request }) => {
      const url = new URL(request.url);
      seen.push(`${request.method} ${url.pathname}${url.search}`);
      return HttpResponse.json({ settings: [] });
    }),
    http.all(at('/odin/v1/settings/*'), ({ request }) => {
      const url = new URL(request.url);
      seen.push(`${request.method} ${url.pathname}${url.search}`);
      return HttpResponse.json({});
    }),
  );
  await signedIn();
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({ list: useSettings('odin'), put: usePutSetting(), drop: useDeleteSetting() }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
  await result.current.put.mutateAsync({ name: 'a/b', value: 1, if_version: 2 });
  await result.current.drop.mutateAsync({ name: 'a', if_version: 3 });
  expect(seen).toEqual([
    'GET /odin/v1/settings?product=odin',
    'PUT /odin/v1/settings/a%2Fb',
    'GET /odin/v1/settings?product=odin',
    'DELETE /odin/v1/settings/a?if_version=3',
    'GET /odin/v1/settings?product=odin',
  ]);
});

test('a known code has our words, an unknown one the message of the server', () => {
  expect(errorText(i18n, { code: 'forbidden', message: 'x' })).toBe('You may not do this.');
  expect(errorText(i18n, { code: 'new_code', message: 'From the server.' })).toBe(
    'From the server.',
  );
});
