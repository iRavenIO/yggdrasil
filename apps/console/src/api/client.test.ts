// @vitest-environment jsdom
import { delay, http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';

import { REFRESH_KEY } from '../auth/oidc';
import { at, denied, heimdall, signedIn } from '../test/fake';
import { api, apiBytes, ApiError } from './client';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  Object.assign(log, { renewals: [], revoked: [], issued: [], expiresIn: 600, next: 1 });
  log.role = 'admin';
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const thing = at('/odin/v1/settings');
const bearer = (request: Request) => request.headers.get('Authorization');

/** Refuses the first access token; answers any later one. */
function staleFirst(seen: Request[] = []) {
  server.use(
    http.all(thing, ({ request }) => {
      seen.push(request);
      return bearer(request) === `Bearer ${log.issued[0]}` ? denied() : HttpResponse.json({});
    }),
  );
  return seen;
}

/** A Heimdall whose renewal answers as given. */
const renewalAnswers = (answer: () => Response | Promise<Response>) =>
  server.use(http.post(at('/heimdall/token'), answer));

const gate = () => {
  let open = () => {};
  const shut = new Promise<void>((resolve) => (open = resolve));
  return { shut, open };
};

test('TenCallsOneRenewal', async () => {
  await signedIn();
  staleFirst();
  log.renewals.length = 0;
  await Promise.all(Array.from({ length: 10 }, () => api('GET', '/odin/v1/settings')));
  expect(log.renewals).toEqual(['refresh-1']);
});

test('TenCallsOneRenewal near the end of the token', async () => {
  log.expiresIn = 20;
  await signedIn();
  server.use(http.get(thing, () => HttpResponse.json({})));
  log.renewals.length = 0;
  await Promise.all(Array.from({ length: 10 }, () => api('GET', '/odin/v1/settings')));
  expect(log.renewals).toHaveLength(1);
});

test('401ThenRetryOnce', async () => {
  await signedIn();
  const seen = staleFirst();
  await expect(api('GET', '/odin/v1/settings')).resolves.toEqual({});
  expect(seen.map(bearer)).toEqual(log.issued.map((token) => `Bearer ${token}`));
  expect(log.renewals).toHaveLength(2);
});

test('Second401SignsOut', async () => {
  const { auth } = await signedIn();
  let calls = 0;
  server.use(http.get(thing, () => (calls++, denied())));
  await expect(api('GET', '/odin/v1/settings')).rejects.toMatchObject({ status: 401 });
  expect(calls).toBe(2);
  expect(auth.state().status).toBe('signed_out');
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
  expect(auth.session.token()).toBeUndefined();
});

test('ErrorShape', async () => {
  await signedIn();
  const body = { code: 'setting_invalid', message: 'Too big.', request_id: 'rqs_9' };
  server.use(
    http.get(thing, () =>
      HttpResponse.json({ error: { ...body, details: { field: 'value' } } }, { status: 400 }),
    ),
    http.get(at('/odin/v1/other'), () =>
      HttpResponse.text('<html>', { status: 502, headers: { 'odin-request-id': 'rqs_2' } }),
    ),
  );
  const error: unknown = await api('GET', '/odin/v1/settings').catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    status: 400,
    code: 'setting_invalid',
    message: 'Too big.',
    requestId: 'rqs_9',
    details: { field: 'value' },
  });
  await expect(api('GET', '/odin/v1/other')).rejects.toMatchObject({
    status: 502,
    code: 'internal',
    requestId: 'rqs_2',
  });
});

test('IdempotencyKeyOnWrites_SameOnRetry', async () => {
  await signedIn();
  const seen = staleFirst();
  await api('PUT', '/odin/v1/settings', { body: { value: 1 } });
  const keys = seen.map((r) => r.headers.get('Idempotency-Key'));
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
  expect(await seen[1]?.text()).toBe('{"value":1}');
  for (const method of ['POST', 'PATCH', 'DELETE', 'GET']) await api(method, '/odin/v1/settings');
  const rest = seen.slice(2).map((r) => r.headers.get('Idempotency-Key'));
  expect(new Set(rest.slice(0, 3)).size).toBe(3);
  expect(rest.slice(0, 3)).not.toContain(null);
  expect(rest[3]).toBeNull();
});

test('a failed network or a 5xx at a renewal keeps the member signed in', async () => {
  const { auth } = await signedIn();
  staleFirst();
  const answers = [
    () => HttpResponse.error(),
    () => HttpResponse.json({ error: 'internal_error' }, { status: 500 }),
    () => HttpResponse.text('bad gateway', { status: 502 }),
    () => HttpResponse.json({ error: { code: 'rate_limited', message: 'm' } }, { status: 429 }),
  ];
  for (const answer of answers) {
    renewalAnswers(answer);
    await expect(api('GET', '/odin/v1/settings')).rejects.toBeInstanceOf(ApiError);
    expect(auth.state().status).toBe('member');
    expect(window.sessionStorage.getItem(REFRESH_KEY)).toBe('refresh-1');
  }
});

test('invalid_grant at a renewal signs out, and no token is in the error', async () => {
  const { auth } = await signedIn();
  staleFirst();
  renewalAnswers(() => HttpResponse.json({ error: 'invalid_grant' }, { status: 401 }));
  const error = (await api('GET', '/odin/v1/settings').catch((e: unknown) => e)) as ApiError;
  expect(error.code).toBe('invalid_grant');
  expect(auth.state().status).toBe('signed_out');
  expect(window.sessionStorage.getItem(REFRESH_KEY)).toBeNull();
  const all = JSON.stringify(Object.entries(error)) + String(error.stack);
  expect(all).not.toContain('refresh-1');
  expect(all).not.toContain(log.issued[0]);
});

test('the new refresh token is stored before the request is repeated', async () => {
  await signedIn();
  const stored: (string | null)[] = [];
  server.use(
    http.get(thing, ({ request }) => {
      stored.push(window.sessionStorage.getItem(REFRESH_KEY));
      return bearer(request) === `Bearer ${log.issued[0]}` ? denied() : HttpResponse.json({});
    }),
  );
  await api('GET', '/odin/v1/settings');
  expect(stored).toEqual(['refresh-1', 'refresh-2']);
  staleFirst();
  log.issued[0] = log.issued[1] ?? '';
  await api('GET', '/odin/v1/settings');
  expect(log.renewals).toEqual(['refresh-0', 'refresh-1', 'refresh-2']);
});

test('an aborted request stays aborted and the renewal goes on', async () => {
  const { auth } = await signedIn();
  const seen = staleFirst();
  const wait = gate();
  const asked = gate();
  renewalAnswers(async () => {
    asked.open();
    await wait.shut;
    return HttpResponse.json({ access_token: 'a.b.c', token_type: 'Bearer', refresh_token: 'r9' });
  });
  const stop = new AbortController();
  const call = api('GET', '/odin/v1/settings', { signal: stop.signal });
  await asked.shut;
  stop.abort();
  await expect(call).rejects.toMatchObject({ name: 'AbortError' });
  wait.open();
  await expect.poll(() => window.sessionStorage.getItem(REFRESH_KEY)).toBe('r9');
  expect(seen).toHaveLength(1);
  expect(auth.state().status).not.toBe('signed_out');

  const early = new AbortController();
  early.abort();
  await expect(api('POST', '/odin/v1/settings', { signal: early.signal })).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(seen).toHaveLength(1);
});

test('a write is not repeated for any reason but a 401', async () => {
  await signedIn();
  for (const answer of [
    () => HttpResponse.text('', { status: 500 }),
    () => HttpResponse.text('', { status: 503 }),
    () => HttpResponse.text('', { status: 429 }),
    () => HttpResponse.text('', { status: 403 }),
    () => HttpResponse.error(),
  ]) {
    let calls = 0;
    server.use(http.post(thing, () => (calls++, answer())));
    await expect(api('POST', '/odin/v1/settings')).rejects.toBeInstanceOf(ApiError);
    expect(calls).toBe(1);
  }
});

test('only requests to the own origin carry the token', async () => {
  await signedIn();
  const elsewhere: Request[] = [];
  server.use(
    http.all('https://evil.example/*', ({ request }) => {
      elsewhere.push(request);
      return HttpResponse.json({});
    }),
    http.get(thing, () => HttpResponse.redirect('https://evil.example/x', 307)),
  );
  for (const path of [
    'https://evil.example/x',
    '//evil.example/x',
    '/\\evil.example/x',
    '\\\\evil.example/x',
    '/\t/evil.example/x',
    'odin/v1/settings',
  ]) {
    await expect(api('GET', path)).rejects.toThrow(TypeError);
  }
  await expect(api('GET', '/odin/v1/settings')).rejects.toBeInstanceOf(ApiError);
  await delay(0);
  expect(elsewhere).toEqual([]);
});

test('a file is sent as it is, with its own type and headers, and read as bytes', async () => {
  await signedIn();
  let got: Request | undefined;
  let sent = '';
  server.use(
    http.put(at('/muninn/v1/spaces/spc_1/files/:file'), async ({ request }) => {
      got = request;
      sent = await request.clone().text();
      return HttpResponse.json({ commit: 1 }, { status: 201 });
    }),
    http.get(at('/muninn/v1/spaces/spc_1/files/:file'), ({ request }) => {
      got = request;
      return new HttpResponse(new Uint8Array([0, 255, 10]), {
        headers: { 'Content-Type': 'text/html', 'odin-version': '3' },
      });
    }),
  );
  const path = `/muninn/v1/spaces/spc_1/files/${encodeURIComponent('path:a/b.md')}`;
  await api('PUT', path, {
    raw: { text: '"as\r\nit is"', type: 'text/markdown' },
    headers: { 'odin-base': '0' },
  });
  expect(sent).toBe('"as\r\nit is"');
  expect(got!.headers.get('Content-Type')).toBe('text/markdown');
  expect(got!.headers.get('odin-base')).toBe('0');
  expect(got!.headers.get('Idempotency-Key')).toBeTruthy();
  expect(new URL(got!.url).pathname).toContain('path%3Aa%2Fb.md');
  const { bytes, headers } = await apiBytes(path, { headers: { Range: 'bytes=0-9' } });
  expect([...new Uint8Array(await bytes.arrayBuffer())]).toEqual([0, 255, 10]);
  // The server's word for the type is not taken over: nothing may open it as a page of ours.
  expect(bytes.type).toBe('application/octet-stream');
  expect(headers.get('odin-version')).toBe('3');
  expect(got!.headers.get('Range')).toBe('bytes=0-9');
  expect(bearer(got!)).toBe(`Bearer ${log.issued.at(-1)}`);
});

test('a 401 that arrives after the renewal uses the new token and renews no more', async () => {
  await signedIn();
  const late = gate();
  server.use(
    http.get(at('/odin/v1/late'), async ({ request }) => {
      if (bearer(request) !== `Bearer ${log.issued[0]}`) return HttpResponse.json({});
      await late.shut;
      return denied();
    }),
  );
  staleFirst();
  log.renewals.length = 0;
  const second = api('GET', '/odin/v1/late');
  await api('GET', '/odin/v1/settings');
  late.open();
  await second;
  expect(log.renewals).toEqual(['refresh-1']);
});
