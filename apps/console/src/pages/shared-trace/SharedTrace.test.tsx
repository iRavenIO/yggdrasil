// @vitest-environment jsdom
// The page of a share link against a fake Saga that answers as its description says.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { I18nextProvider } from 'react-i18next';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import type { components } from '../../api/generated/saga';
import { i18n } from '../../i18n';
import SharedTrace from './SharedTrace';

type Shared = components['schemas']['SharedTrace'];

const token = 'a'.repeat(43);
const at = '2026-12-01T10:00:00Z';
const tree: Shared = {
  trace: {
    trace: 'trc_1',
    first_at: at,
    last_at: at,
    root_name: 'support-reply',
    root_kind: 'call',
    spans: 1,
    calls: 1,
    errors: 0,
    ms: 900,
    input_token: 12,
    output_token: 34,
    credits: 5,
  },
  spans: [
    {
      span: 'spn_1',
      parent: '',
      kind: 'call',
      name: 'support-reply',
      source: 'gateway',
      at,
      ms: 900,
      first_ms: 100,
      status: 'ok',
      code: '',
      model_name: 'small',
      model: 'mdl_1',
      provider: 'prv_1',
      route: 'rte_1',
      door: '',
      rule: '',
      policy: '',
      cached: false,
      stream: false,
      prompt_name: '',
      prompt_version: 0,
      usage: {} as components['schemas']['Usage'],
      credits: 5,
      guard_credits: 0,
      tags: {},
      meta: {},
      level: 'all',
      held_credits: 0,
      withheld: false,
      stands_for: 0,
      input: JSON.stringify({
        messages: [{ role: 'user', content: '<img src=x onerror=alert(1)>' }],
      }),
      output: 'javascript:alert(2)',
      media: [],
      cut: [],
    },
  ],
  scores: [],
  content: true,
  expires_at: '2026-12-02T10:00:00Z',
};

const server = setupServer();
let sent: Request[] = [];
server.events.on('request:start', ({ request }) => void sent.push(request));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  window.history.replaceState(null, '', `/console/shared-trace#${token}`);
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

const answers = (answer: () => Response) => server.use(http.get(`*/saga/shared/${token}`, answer));
const show = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <SharedTrace />
    </I18nextProvider>,
  );

test('shows the trace with no session, keeps search engines out and runs nothing of it', async () => {
  answers(() => HttpResponse.json(tree));
  const asked = vi.spyOn(globalThis, 'fetch');
  show();
  expect(await screen.findByRole('heading', { name: 'support-reply' })).toBeTruthy();
  expect(screen.getByText(/It works until/)).toBeTruthy();
  expect(screen.getAllByText(/<img src=x onerror=alert\(1\)>/).length).toBeGreaterThan(0);
  expect(document.querySelector('img')).toBeNull();
  expect(document.querySelector('a[href^="javascript:"]')).toBeNull();
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(sent.map((one) => new URL(one.url).pathname)).toEqual([`/saga/shared/${token}`]);
  expect(sent[0]!.headers.get('authorization')).toBeNull();
  expect(asked.mock.calls[0]![1]).toMatchObject({
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toMatch(/noindex/);
  expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe(
    'no-referrer',
  );
});

test.each([404, 401, 403, 410, 400])('a link answered with %i is told alike', async (status) => {
  answers(() => HttpResponse.json({ error: { code: 'trace_not_found' } }, { status }));
  show();
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.sharedTrace.gone'));
  expect(screen.queryByRole('button', { name: i18n.t('common.retry') })).toBeNull();
});

test('a token of another form is not asked for', async () => {
  window.history.replaceState(null, '', '/console/shared-trace#../v1/traces');
  show();
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.sharedTrace.gone'));
  expect(sent).toEqual([]);
});

test('a server that is away is said, and can be asked again', async () => {
  answers(() => new HttpResponse('<html>bad gateway</html>', { status: 502 }));
  show();
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.sharedTrace.away'));
  server.resetHandlers();
  answers(() => HttpResponse.json(tree));
  fireEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'support-reply' })).toBeTruthy());
  // The button left with its state: the keyboard goes on at the heading of what follows.
  await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'));
});

test('too many readers is said in its own words', async () => {
  answers(() => HttpResponse.json({ error: { code: 'rate_limited' } }, { status: 429 }));
  show();
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.sharedTrace.busy'));
});
