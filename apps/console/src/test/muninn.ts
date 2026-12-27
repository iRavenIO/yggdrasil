// A fake Muninn: the numbers of a space, its files, tables and shared spaces, as the handlers of the
// pinned commit answer them (api/SOURCES).
import { http, HttpResponse } from 'msw';

import type { components } from '../api/generated/muninn';
import { at } from './fake';
import type { heimdall } from './fake';
import { failure, json } from './render';

type Schemas = components['schemas'];
export type FakeFile = Schemas['File'];

export interface Asked {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Headers;
  body: string;
}

export const day = '2026-12-01T10:00:00.000Z';

export const file = (path: string, more: Partial<FakeFile> = {}): FakeFile => ({
  id: `fil_${[...path].reduce((sum, one) => (sum * 31 + one.codePointAt(0)!) % 1e9, 7)}`,
  path,
  kind: path.endsWith('.md') ? 'note' : path.endsWith('.db') ? 'table' : 'text',
  media_type: 'text/plain',
  version: 3,
  size: 5,
  sha256: 'x',
  changed_at: day,
  changed_by: 'user',
  deleted_at: null,
  tags: [],
  ...more,
});

export const sharedSpace = (more: Partial<Schemas['SharedSpace']> = {}) => ({
  id: 'spc_1',
  name: 'Handbook',
  description: 'How we work',
  read: 'all_users' as const,
  write: ['grp_1'],
  template_id: null,
  state: 'ready' as const,
  version: 4,
  created_by: 'usr_1',
  created_at: day,
  updated_at: day,
  ...more,
});

export const settingOfAccess = (value: unknown) => ({
  name: 'muninn.members.access',
  product: 'muninn',
  type: 'text',
  value,
  default: 'logged',
  limits: { min: null, max: null, allowed: null, format: null, max_items: null },
  write_role: 'owner',
  locked: false,
  is_set: true,
  version: 1,
  updated_by: null,
  updated_at: null,
});

export function muninn(server: ReturnType<typeof heimdall>['server']) {
  const fresh = () => ({
    mode: 'logged' as unknown,
    numbers: {
      kind: 'user',
      files: 2,
      bytes: 2_000_000,
      limit_bytes: 1_073_741_824,
      head: 9,
      changed_at: day as string | null,
      template: { id: 'tpl_1', version: 1 },
    },
    files: [file('notes/plan.md'), file('todo.md')],
    /** The bytes of a file by its id, for every version. */
    content: {} as Record<string, Uint8Array | string>,
    shared: [sharedSpace()] as object[],
    schema: { tables: [], user_version: 0 } as Schemas['SqlSchema'],
    rows: (() => ({ columns: [], rows: [], truncated: false, version: 3 })) as (
      body: Schemas['SqlQuery'],
    ) => object | Response,
    refs: [] as object[],
    versions: [{ version: 3, size: 5, at: day, author: 'user', commit: 9 }] as object[],
    /** Answers in place of the route when it gives something. */
    instead: undefined as
      undefined | ((asked: Asked) => Response | Promise<Response | undefined> | undefined),
  });
  const state = fresh();
  const asked: Asked[] = [];

  const handle =
    (answer: (one: Asked, params: Record<string, string>) => Response | object | undefined) =>
    async ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
      const url = new URL(request.url);
      const one: Asked = {
        method: request.method,
        path: url.pathname,
        query: url.searchParams,
        headers: request.headers,
        body: await request.clone().text(),
      };
      asked.push(one);
      const instead = await state.instead?.(one);
      if (instead) return instead;
      const words = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]));
      const given = answer(one, words) ?? failure(404, 'file_not_found');
      return given instanceof Response ? given : json(given);
    };

  const space = '/muninn/v1/spaces/:space';
  const find = (ref: string) =>
    state.files.find((one) => one.id === ref || `path:${one.path}` === ref);
  const written = (one: FakeFile | undefined, change: Partial<FakeFile>) => {
    if (!one) return undefined;
    Object.assign(one, change);
    return { commit: 10, file: { ...one } };
  };

  const handlers = () => [
    http.get(at('/odin/v1/settings/muninn.members.access'), () => {
      asked.push({
        method: 'GET',
        path: '/odin/v1/settings/muninn.members.access',
        query: new URLSearchParams(),
        headers: new Headers(),
        body: '',
      });
      return state.mode === undefined
        ? failure(503, 'store_unavailable')
        : json(settingOfAccess(state.mode));
    }),
    http.get(at('/heimdall/v1/users/:id'), ({ params }) =>
      json({
        id: params['id'],
        email: 'ines@example.test',
        display_name: params['id'] === 'usr_9' ? 'Ines Duarte' : 'Ada',
        status: 'active',
        role: '',
        groups: [],
        attributes: {},
      }),
    ),
    http.get(at('/heimdall/v1/groups'), () =>
      json({
        groups: [
          { id: 'grp_1', name: 'Support', members: 2, created_at: day },
          { id: 'grp_2', name: 'Sales', members: 1, created_at: day },
        ],
      }),
    ),
    http.get(
      at('/muninn/v1/admin/shared'),
      handle(() => ({ spaces: state.shared })),
    ),
    http.post(
      at('/muninn/v1/admin/shared'),
      handle((one) => {
        const made = sharedSpace({ id: 'spc_2', version: 1, ...JSON.parse(one.body) });
        state.shared.push(made);
        return json(made, 201);
      }),
    ),
    http.get(
      at('/muninn/v1/admin/shared/:id'),
      handle(
        (_, { id }) =>
          state.shared.find((one) => 'id' in one && one.id === id) ??
          failure(404, 'space_not_found'),
      ),
    ),
    http.patch(
      at('/muninn/v1/admin/shared/:id'),
      handle((one, { id }) => {
        const row = state.shared.find((each) => 'id' in each && each.id === id);
        return Object.assign(row ?? {}, JSON.parse(one.body), { version: 5 });
      }),
    ),
    http.delete(
      at('/muninn/v1/admin/shared/:id'),
      handle((_, { id }) => {
        state.shared = state.shared.filter((one) => 'id' in one && one.id !== id);
        return new HttpResponse(null, { status: 204 });
      }),
    ),
    http.get(
      at(space),
      handle(() => state.numbers),
    ),
    http.get(
      at(`${space}/files/:file/facts`),
      handle(() => undefined),
    ),
    // The member's own request: asked once a POST has been made.
    http.get(
      at(`${space}/access/requests`),
      handle(() => ({
        request: asked.some((one) => one.method === 'POST' && one.path.endsWith('/access/requests'))
          ? { state: 'asked', asked_at: '2026-12-20T10:00:00Z', until: null, retry_after: 0 }
          : null,
      })),
    ),
    http.post(
      at(`${space}/access/requests`),
      handle((one) =>
        json(
          {
            id: 'grt_1',
            member: { id: 'usr_1' },
            reason: JSON.parse(one.body).reason,
            state: 'asked',
            asked_at: day,
            until: null,
          },
          201,
        ),
      ),
    ),
    http.get(
      at(`${space}/files`),
      handle(({ query }) => {
        const trash = query.get('trash') === '1';
        const all = state.files
          .filter(
            (one) =>
              (one.deleted_at !== null) === trash &&
              one.path.startsWith(query.get('prefix') ?? '') &&
              (!query.get('kind') || one.kind === query.get('kind')),
          )
          .sort((a, b) => (a.path < b.path ? -1 : 1));
        const from = Number(query.get('after') ?? 0);
        const to = from + Number(query.get('limit') ?? 50);
        return { files: all.slice(from, to), next_after: to < all.length ? String(to) : null };
      }),
    ),
    http.get(
      at(`${space}/files/:file`),
      handle((one, { file: ref = '' }) => {
        const found = find(ref);
        if (!found) return undefined;
        const kept = state.content[found.id] ?? 'hello';
        const whole = typeof kept === 'string' ? new TextEncoder().encode(kept) : kept;
        const range = /^bytes=0-(\d+)$/.exec(one.headers.get('Range') ?? '');
        const part = range ? whole.slice(0, Number(range[1]) + 1) : whole;
        return new HttpResponse(new Uint8Array(part), {
          status: range ? 206 : 200,
          headers: {
            'Content-Type': 'text/html',
            'odin-version': one.query.get('version') ?? String(found.version),
          },
        });
      }),
    ),
    http.put(
      at(`${space}/files/:file`),
      handle((one, { file: ref = '' }) => {
        const base = Number(one.headers.get('odin-base'));
        const found = find(ref);
        if (base === 0 && !found) {
          const made = file(ref.slice('path:'.length), { version: 1, size: one.body.length });
          state.files.push(made);
          state.content[made.id] = one.body;
          return json({ commit: 10, file: made }, 201);
        }
        if (!found || base !== found.version) {
          return failure(409, 'version_conflict', { version: found?.version ?? 0 });
        }
        state.content[found.id] = one.body;
        return written(found, { version: base + 1, size: one.body.length });
      }),
    ),
    http.delete(
      at(`${space}/files/:file`),
      handle((_, { file: ref = '' }) => {
        written(find(ref), { deleted_at: day });
        return { commit: 10 };
      }),
    ),
    http.post(
      at(`${space}/files/:file/move`),
      handle((one, { file: ref = '' }) =>
        written(find(ref), { path: String(JSON.parse(one.body).path) }),
      ),
    ),
    http.post(
      at(`${space}/files/:file/restore`),
      handle((one, { file: ref = '' }) =>
        written(find(ref), {
          deleted_at: null,
          ...(JSON.parse(one.body).version && { version: 4 }),
        }),
      ),
    ),
    http.get(
      at(`${space}/files/:file/versions`),
      handle(() => ({ versions: state.versions })),
    ),
    http.get(
      at(`${space}/refs/:file/out`),
      handle(() => ({ refs: state.refs, unread: [] })),
    ),
    http.get(
      at(`${space}/sql/schema`),
      handle(() => state.schema),
    ),
    http.post(
      at(`${space}/sql/query`),
      handle((one) => state.rows(JSON.parse(one.body))),
    ),
    http.post(
      at(`${space}/sql/exec`),
      handle((one) => {
        const { base, file: ref } = JSON.parse(one.body);
        written(find(ref), { version: base + 1 });
        return { version: base + 1, commit: 10, changed: 2 };
      }),
    ),
  ];

  /** What was asked that shows content: every route but the numbers and the shared spaces' rows. */
  const content = () =>
    asked.filter((one) => /^\/muninn\/v1\/spaces\/[^/]+\/(?!access\/requests)/.test(one.path));

  return {
    state,
    asked,
    content,
    start: () => {
      Object.assign(state, fresh());
      asked.length = 0;
      server.use(...handlers());
    },
  };
}
