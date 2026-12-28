// The one client of the API. Only a path of this installation is
// asked, so the access token never leaves the console's own origin.

import { forget, report } from './health';
import { saved } from '../shell/held';

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId = '',
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** What the client needs of the sign-in. */
export interface Session {
  token(): { value: string; expiresAt: number } | undefined;
  /** Gets new tokens. It throws an ApiError with the code invalid_grant when the session is over. */
  refresh(): Promise<void>;
  /**
   * Forgets the tokens of the tab; the console then goes to sign-in. `refused` says that even a new
   * token was not accepted: the member is then asked, not signed in silently.
   */
  end(refused?: boolean): void;
}

const EARLY_MS = 30_000;
const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let session: Session | undefined;
let renewal: Promise<void> | undefined;

export function connect(next: Session | undefined): void {
  session = next;
  renewal = undefined;
  forget();
}

/** One renewal at a time: every caller gets the same promise. */
export function renew(): Promise<void> {
  const current = session;
  if (!current) return Promise.reject(new ApiError(401, 'missing_credentials', 'Not signed in.'));
  if (!renewal) {
    const mine: Promise<void> = current
      .refresh()
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'invalid_grant') current.end();
        throw error;
      })
      .finally(() => {
        if (renewal === mine) renewal = undefined;
      });
    renewal = mine;
  }
  return renewal;
}

/** Asked again after each wait: another caller that waited too may have begun the next renewal. */
export const isRenewing = () => renewal !== undefined;

/** Waits until a renewal that is under way has ended, and one that failed has also ended the session. */
export async function noRenewal(): Promise<void> {
  await renewal?.catch(() => {});
}

/** A token made after now: a renewal that is on its way already may still say what was true before. */
export async function renewAfresh(): Promise<void> {
  await renewal?.catch(() => {});
  await renew();
}

// The request stops waiting when it is aborted; the renewal itself goes on for the others.
function unlessAborted(work: Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  if (!signal) return work;
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function renewEarly(signal: AbortSignal | undefined): Promise<void> {
  const token = session?.token();
  if (!token || token.expiresAt - Date.now() > EARLY_MS) return;
  try {
    await unlessAborted(renew(), signal);
  } catch (error) {
    signal?.throwIfAborted();
    const ended = error instanceof ApiError && error.code === 'invalid_grant';
    // A token that has not ended yet still works while Heimdall does not answer.
    if (ended || token.expiresAt <= Date.now()) throw error;
  }
}

function address(path: string, query: Record<string, unknown> | undefined): URL {
  const origin = window.location.origin;
  const url = new URL(path, origin);
  if (!path.startsWith('/') || path.includes('\\') || url.origin !== origin) {
    throw new TypeError('api: the path is not a path of this installation.');
  }
  for (const [name, value] of Object.entries(query ?? {})) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one !== undefined && one !== null) url.searchParams.append(name, String(one));
    }
  }
  return url;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

async function failure(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined);
  const error = record(record(body)?.error);
  const header = response.headers.get('odin-request-id') ?? '';
  const { code, message, request_id: id, details } = error ?? {};
  if (typeof code !== 'string' || typeof message !== 'string') {
    const words = `The server answered with status ${response.status}.`;
    return new ApiError(response.status, 'internal', words, header);
  }
  return new ApiError(
    response.status,
    code,
    message,
    typeof id === 'string' ? id : header,
    details,
  );
}

export interface ApiOptions {
  query?: Record<string, unknown> | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
  idempotencyKey?: string | undefined;
  /** A body that is sent as it is, in place of JSON. */
  raw?: { text: string | ArrayBuffer; type: string };
  /** What a route asks for in a header, such as the version a change was made from. */
  headers?: Record<string, string>;
}

/** Sends one request with the token; after a 401 once more with a new one. */
async function request(
  method: string,
  path: string,
  opts: ApiOptions,
  accept: string,
  endsSession: boolean,
): Promise<Response> {
  const { signal, raw } = opts;
  const body = raw ? raw.text : opts.body === undefined ? undefined : JSON.stringify(opts.body);
  const url = address(path, opts.query);
  const headers = new Headers({ ...opts.headers, Accept: accept });
  if (body !== undefined) headers.set('Content-Type', raw?.type ?? 'application/json');
  if (WRITES.has(method)) {
    headers.set('Idempotency-Key', opts.idempotencyKey ?? crypto.randomUUID());
  }
  const send = async (token: string | undefined): Promise<Response> => {
    signal?.throwIfAborted();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    try {
      const answer = await fetch(url, {
        method,
        headers,
        // A redirect could take the request to another address.
        redirect: 'error',
        ...(body === undefined ? {} : { body }),
        ...(signal ? { signal } : {}),
      });
      if ([502, 503, 504].includes(answer.status)) report(url.pathname, false);
      else if (answer.ok) {
        report(url.pathname, true);
        if (WRITES.has(method)) saved();
      }
      return answer;
    } catch {
      signal?.throwIfAborted();
      report(url.pathname, false);
      throw new ApiError(0, 'internal', 'The server did not answer.');
    }
  };

  await renewEarly(signal);
  const used = session?.token()?.value;
  let response = await send(used);
  // A wrong password or code says nothing about the token, and is never sent a second time.
  const wrong =
    response.status === 401 && (await failure(response.clone())).code === 'invalid_credentials';
  if (response.status === 401 && used && !wrong) {
    // Another request may have renewed since this one was sent.
    if (session?.token()?.value === used) await unlessAborted(renew(), signal);
    signal?.throwIfAborted();
    const next = session?.token()?.value;
    if (next) {
      response = await send(next);
      if (response.status === 401 && endsSession) session?.end(true);
    }
  }
  if (!response.ok) throw await failure(response);
  return response;
}

/**
 * A stream of events: the answer with its body still to be read. A second 401 is thrown and does not
 * end the sign-in, so that the page can say why the stream stopped.
 */
export function apiStream(path: string, opts: ApiOptions = {}): Promise<Response> {
  return request('GET', path, opts, 'text/event-stream', false);
}

/**
 * A call whose answer is a stream of events, such as a model's. It is a write, and like a stream that
 * is read it does not end the sign-in by a second 401.
 */
export function apiStreamCall(path: string, opts: ApiOptions = {}): Promise<Response> {
  return request('POST', path, opts, 'text/event-stream', false);
}

/**
 * The bytes of a file. They get no type but the one that no browser opens: what the server says a
 * stranger's file is must never make it a page of the console's own origin.
 */
export async function apiBytes(
  path: string,
  opts: ApiOptions = {},
): Promise<{ bytes: Blob; headers: Headers }> {
  const { signal } = opts;
  const response = await request('GET', path, opts, '*/*', true);
  const { headers } = response;
  try {
    const all = await response.blob();
    signal?.throwIfAborted();
    return { bytes: all.slice(0, all.size, 'application/octet-stream'), headers };
  } catch {
    signal?.throwIfAborted();
    const id = headers.get('odin-request-id') ?? '';
    throw new ApiError(response.status, 'internal', 'The answer was broken off.', id);
  }
}

/** The answer with its headers, for a route that says something in them. */
export async function apiAnswer<T>(
  method: string,
  path: string,
  opts: ApiOptions = {},
): Promise<{ body: T; headers: Headers }> {
  const { signal } = opts;
  const response = await request(method, path, opts, 'application/json', true);
  const { headers } = response;
  if (response.status === 204) return { body: undefined as T, headers };
  try {
    return { body: (await response.json()) as T, headers };
  } catch {
    signal?.throwIfAborted();
    const id = headers.get('odin-request-id') ?? '';
    throw new ApiError(response.status, 'internal', 'The answer could not be read.', id);
  }
}

export const api = <T>(method: string, path: string, opts?: ApiOptions): Promise<T> =>
  apiAnswer<T>(method, path, opts).then((answer) => answer.body);
