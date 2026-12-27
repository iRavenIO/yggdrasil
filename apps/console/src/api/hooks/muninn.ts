// Muninn: the numbers of a space, its files and tables, and the shared spaces, as the handlers of the pinned commit answer them (api/SOURCES).
import { useQuery } from '@tanstack/react-query';

import { api, apiBytes } from '../client';
import type { components, paths } from '../generated/muninn';

type Schemas = components['schemas'];
export type SpaceNumbers = Schemas['SpaceNumbers'];
export type SharedSpace = Schemas['SharedSpace'];
export type SharedSpaceWrite = Schemas['SharedSpaceRequest'];
export type AccessRequest = Schemas['AccessRequest'];
export type SpaceFile = Schemas['File'];
export type FileVersion = Schemas['VersionList']['versions'][number];
export type TableSchema = Schemas['SqlSchema']['tables'][number];
export type SqlValue = Schemas['SqlValue'];
export type SqlRows = Schemas['SqlRows'];

export const sharedKeys = ['muninn', 'shared'] as const;
const pageOfFiles = 100;

const join = (...parts: string[]) => parts.map((part) => encodeURIComponent(part)).join('/');
export const sharedRoute = (...parts: string[]) =>
  ['/muninn/v1/admin/shared', ...(parts.length ? [join(...parts)] : [])].join('/');
export const spaceRoute = (space: string, ...parts: string[]) =>
  `/muninn/v1/spaces/${join(space, ...parts)}`;
/** A file named by its path stands in one part of the address, its slashes encoded. */
export const pathRoute = (space: string, path: string) =>
  spaceRoute(space, 'files', `path:${path}`);

/** The numbers of a space. They show no content, so nothing is recorded. */
export const useNumbers = (space: string, enabled: boolean) =>
  useQuery({
    queryKey: ['muninn', 'numbers', space],
    queryFn: ({ signal }) => api<SpaceNumbers>('GET', spaceRoute(space), { signal }),
    enabled,
  });

export const useSharedSpaces = (enabled = true) =>
  useQuery({
    queryKey: sharedKeys,
    queryFn: ({ signal }) =>
      api<Schemas['SharedSpaceList']>('GET', sharedRoute(), { signal }).then((one) => one.spaces),
    enabled,
  });

export const useSharedSpace = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: [...sharedKeys, id],
    queryFn: ({ signal }) => api<SharedSpace>('GET', sharedRoute(id), { signal }),
    enabled,
  });

/** Where the member is in a space. A prefix is the beginning of a path, as the server takes it. */
export interface Place {
  prefix: string;
  kind: string;
  trash: boolean;
}

type Signal = AbortSignal | undefined;

/*
 * From here on each function reads something of a space, and a read of a user's space is a record
 * that the user sees. None of them is a query of a cache, which would read again by itself. They are
 * called by a press, through `pages/data/look.ts`.
 */

/** One page of the files of a place, the first or the one after. */
export const readFiles = (space: string, place: Place, after: string | undefined, signal: Signal) =>
  api<Schemas['FileList']>('GET', spaceRoute(space, 'files'), {
    query: {
      prefix: place.prefix || undefined,
      kind: place.kind || undefined,
      trash: place.trash ? 1 : undefined,
      after,
      limit: pageOfFiles,
    },
    signal,
  });

/**
 * What the server says about one file now, or nothing when it is not at its path any more. There is no
 * route for one file, but its path is the first of those that begin with it.
 */
export async function readFile(space: string, file: SpaceFile, trash: boolean, signal?: Signal) {
  const { files } = await api<Schemas['FileList']>('GET', spaceRoute(space, 'files'), {
    // In the trash two files may have had one path.
    query: { prefix: file.path, trash: trash ? 1 : undefined, limit: trash ? 200 : 1 },
    signal,
  });
  return files.find((one) => one.id === file.id);
}

/** The bytes of one version, whole or only so many from the beginning. */
export const readBytes = (
  space: string,
  file: { id: string; version: number },
  signal: Signal,
  most?: number,
) =>
  apiBytes(spaceRoute(space, 'files', file.id), {
    query: { version: file.version },
    ...(most !== undefined && { headers: { Range: `bytes=0-${most - 1}` } }),
    signal,
  }).then((answer) => answer.bytes);

export const readVersions = (space: string, file: string, signal: Signal) =>
  api<Schemas['VersionList']>('GET', spaceRoute(space, 'files', file, 'versions'), {
    signal,
  }).then((answer) => answer.versions);

export const readRefs = (space: string, file: string, signal: Signal) =>
  api<Schemas['RefsOut']>('GET', spaceRoute(space, 'refs', file, 'out'), { signal });

export const readSchema = (space: string, file: SpaceFile, signal: Signal) =>
  api<Schemas['SqlSchema']>('GET', spaceRoute(space, 'sql', 'schema'), {
    query: { file: file.id, version: file.version },
    signal,
  });

export const query = (space: string, body: Schemas['SqlQuery'], signal: Signal) =>
  api<SqlRows>('POST', spaceRoute(space, 'sql', 'query'), { body, signal });

export type AdminView = Schemas['AdminView'];
export type ViewNew = Schemas['ViewNew'];
export type ViewChange = Schemas['ViewChange'];
export type ViewColumn = Schemas['ViewColumn'];
export type TemplateStep = Schemas['TemplateStep'];

export const viewKeys = ['muninn', 'views'] as const;
export const viewRoute = (...parts: string[]) =>
  ['/muninn/v1/admin/views', ...(parts.length ? [join(...parts)] : [])].join('/');

export const useViews = () =>
  useQuery({
    queryKey: viewKeys,
    queryFn: ({ signal }) =>
      api<Schemas['AdminViewList']>('GET', viewRoute(), { signal }).then((one) =>
        [...one.views].sort((a, b) => a.position - b.position),
      ),
  });

/**
 * The steps that the newest active version of the default template of a user's space is made of;
 * none where there is no such template.
 */
export const useTemplateSteps = () =>
  useQuery({
    queryKey: ['muninn', 'templates', 'default'],
    queryFn: async ({ signal }) => {
      const base = '/muninn/v1/admin/templates';
      const { templates } = await api<Schemas['TemplateList']>('GET', base, { signal });
      const found = templates.find((one) => one.is_default && one.for === 'user');
      if (!found) return [];
      const path = `${base}/${join(found.id)}`;
      const whole = await api<Schemas['Template']>('GET', path, { signal });
      const newest = whole.versions
        .filter((one) => one.state === 'active')
        .sort((a, b) => b.version - a.version)[0];
      return newest?.steps ?? [];
    },
  });

/** How the member's own newest request to a user stands. */
export type OwnRequest =
  paths['/muninn/v1/spaces/{user}/access/requests']['get']['responses']['200']['content']['application/json'];
