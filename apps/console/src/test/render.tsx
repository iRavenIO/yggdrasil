// The whole console at an address, signed in with a role, against a fake server.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { http, HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { expect } from 'vitest';

import { ProductsContext } from '../api/products';
import { createQueryClient } from '../api/query';
import { App } from '../App';
import { AuthProvider } from '../auth/AuthProvider';
import { i18n } from '../i18n';
import { at, signedIn } from './fake';
import type { heimdall } from './fake';

export interface Sent {
  method: string;
  path: string;
  query: string;
  body: string;
}

export const json = (body: object, status = 200) => HttpResponse.json(body, { status });
export const failure = (status: number, code: string, details?: object) =>
  json({ error: { code, message: `server: ${code}`, request_id: 'rqs_9', details } }, status);

/** What the shell asks for on every page. */
export const around = () => [
  http.get(at('/odin/v1/brand'), () => new HttpResponse(null, { status: 404 })),
  http.get(at('/odin/v1/install'), () => json({ state: 'installed', version: '1' })),
  http.get(at('/odin/v1/alerts'), () => json({ alerts: [], next_cursor: null })),
];

/** Records what the pages send. */
export function record(server: ReturnType<typeof heimdall>['server']) {
  const sent: Sent[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (/^\/(heimdall\/v1|odin\/v1\/settings)/.test(url.pathname)) {
      const entry = { method: request.method, path: url.pathname, query: url.search, body: '' };
      sent.push(entry);
      void request
        .clone()
        .text()
        .then((body) => (entry.body = body));
    }
  });
  return sent;
}

export async function show(
  log: ReturnType<typeof heimdall>['log'],
  path: string,
  role: string,
  /** The products that are on, as Root hands them on; none means all. */
  products?: readonly string[],
) {
  log.role = role;
  window.history.replaceState(null, '', `/console${path}`);
  const { auth, went } = await signedIn();
  const client = createQueryClient();
  const user = userEvent.setup();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AuthProvider auth={auth}>
          <ProductsContext value={products}>
            <App go={() => {}} reload={() => {}} />
          </ProductsContext>
        </AuthProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await screen.findByRole('navigation', { name: 'Main' });
  return { ...view, user, client, went };
}

export async function accessible() {
  const found = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
  // A dialog of the library hides what is behind it, which axe cannot tell from a region.
  expect(found.violations.filter((v) => v.id !== 'region').map((v) => v.id)).toEqual([]);
}
