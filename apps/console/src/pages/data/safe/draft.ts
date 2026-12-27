// A section while it is edited, and what of it is sent: only the fields that its kind has.
import type { AdminView, ViewColumn, ViewNew } from '../../../api/hooks/muninn';

export type Kind = AdminView['kind'];
export const kinds: Kind[] = ['notes', 'table', 'form', 'memory', 'files'];
/** The languages of the portal. */
export const languages = ['en', 'nl', 'de'] as const;
export const inputs: ViewColumn['input'][] = [
  'text',
  'long_text',
  'number',
  'money',
  'date',
  'time',
  'date_time',
  'yes_no',
  'choice',
  'many_choices',
  'email',
  'phone',
  'link',
  'file',
];
export const memoryKinds = ['fact', 'preference'];

export type Texts = Record<string, string>;

export interface Draft {
  title: Texts;
  description: Texts;
  icon: string;
  kind: Kind;
  space: string;
  folder: string;
  file: string;
  table: string;
  /** Of a form: the key of its row; empty is the first row. */
  row: string;
  sort: 'name' | 'changed';
  subfolders: boolean;
  starter: string;
  types: string[];
  maxMb: number | null;
  columns: ViewColumn[];
  key: string;
  sortColumn: string;
  sortDir: 'asc' | 'desc';
  pageSize: number | null;
  memory: string[];
  labels: Record<string, Texts>;
  groupBy: 'kind' | 'month';
  canAdd: boolean;
  all: boolean;
  groups: string[];
  canEdit: boolean;
  enabled: boolean;
  minVersion: number | null;
}

export function draftOf(view?: AdminView): Draft {
  const source = view?.source ?? {};
  const config = view?.config ?? {};
  const sort = typeof config.sort === 'object' ? config.sort : undefined;
  const visible = view?.visible_to ?? 'all';
  return {
    title: { ...view?.title },
    description: { ...view?.description },
    icon: view?.icon ?? 'folder',
    kind: view?.kind ?? 'notes',
    space: source.space ?? '',
    folder: source.folder ?? '',
    file: source.file ?? '',
    table: source.table ?? '',
    row: typeof source.row === 'object' ? source.row.key : '',
    sort: config.sort === 'changed' ? 'changed' : 'name',
    subfolders: config.subfolders ?? false,
    starter: config.starter ?? '',
    types: config.types ?? [],
    maxMb: config.max_mb ?? null,
    columns: config.columns ?? [],
    key: config.key ?? '',
    sortColumn: sort?.column ?? '',
    sortDir: sort?.dir ?? 'asc',
    pageSize: config.page_size ?? null,
    memory: config.kinds ?? memoryKinds,
    labels: config.labels ?? {},
    groupBy: config.group_by ?? 'kind',
    canAdd: config.can_add ?? false,
    all: visible === 'all',
    groups: visible === 'all' ? [] : visible,
    canEdit: view?.can_edit ?? true,
    enabled: view?.enabled ?? false,
    minVersion: view?.min_template_version ?? null,
  };
}

/** Without the languages that were left empty. */
const said = (texts: Texts) =>
  Object.fromEntries(Object.entries(texts).filter(([, text]) => text.trim() !== ''));

export function bodyOf(draft: Draft): ViewNew {
  const { kind } = draft;
  const space = draft.space && { space: draft.space };
  const source: ViewNew['source'] =
    kind === 'memory'
      ? {}
      : kind === 'notes' || kind === 'files'
        ? { ...space, folder: draft.folder }
        : {
            ...space,
            file: draft.file,
            table: draft.table,
            ...(kind === 'form' && { row: draft.row ? { key: draft.row } : 'first' }),
          };
  const columns = draft.columns.map((one) => {
    const { choices, ...rest } = one;
    const chosen = one.input === 'choice' || one.input === 'many_choices';
    return {
      ...rest,
      label: said(one.label),
      ...(chosen && {
        choices: (choices ?? []).map((each) => ({ ...each, label: said(each.label) })),
      }),
    };
  });
  const config: NonNullable<ViewNew['config']> =
    kind === 'notes'
      ? { sort: draft.sort, subfolders: draft.subfolders, starter: draft.starter }
      : kind === 'files'
        ? {
            subfolders: draft.subfolders,
            types: draft.types,
            ...(draft.maxMb !== null && { max_mb: draft.maxMb }),
          }
        : kind === 'memory'
          ? {
              kinds: draft.memory,
              labels: Object.fromEntries(
                draft.memory.flatMap((one) => {
                  const label = said(draft.labels[one] ?? {});
                  return Object.keys(label).length ? [[one, label]] : [];
                }),
              ),
              group_by: draft.groupBy,
              can_add: draft.canAdd,
            }
          : {
              columns,
              ...(draft.key && { key: draft.key }),
              ...(kind === 'table' && {
                ...(draft.sortColumn && {
                  sort: { column: draft.sortColumn, dir: draft.sortDir },
                }),
                ...(draft.pageSize !== null && { page_size: draft.pageSize }),
              }),
            };
  return {
    title: said(draft.title),
    description: said(draft.description),
    icon: draft.icon,
    kind,
    source,
    config,
    visible_to: draft.all ? 'all' : draft.groups,
    can_edit: draft.canEdit,
    enabled: draft.enabled,
    ...(draft.minVersion !== null && { min_template_version: draft.minVersion }),
  };
}

/**
 * The fields of the edited section that differ from the section as it was read. An emptied version of
 * the template is the first one: a field that is left out stays as it was.
 */
export function changesOf(read: Draft, edited: Draft): Partial<ViewNew> {
  const before = new Map<string, unknown>(Object.entries(bodyOf(read)));
  const after = bodyOf({ ...edited, minVersion: edited.minVersion ?? 1 });
  return Object.fromEntries(
    Object.entries(after).filter(
      ([field, value]) => JSON.stringify(value) !== JSON.stringify(before.get(field)),
    ),
  );
}

/**
 * Made-up rows for the preview, each value in the form that a real row has: money in whole cents, a
 * yes or no as 1 or 0, several choices as the JSON text of a list, a file as its id.
 */
export function sampleRows(draft: Draft, language: string): Record<string, unknown>[] {
  const numbers = [1, 2, 3];
  const folder = draft.folder.replace(/\/+$/, '');
  if (draft.kind === 'notes') return numbers.map((n) => ({ path: `${folder}/note-${n}.md` }));
  if (draft.kind === 'files') return numbers.map((n) => ({ path: `${folder}/file-${n}.pdf` }));
  if (draft.kind === 'memory') {
    return numbers.map((n) => ({
      kind: draft.memory[(n - 1) % Math.max(draft.memory.length, 1)] ?? 'fact',
      text: `Sample ${n}`,
      at: `2026-01-1${n}T1${n}:00:00Z`,
      author: 'assistant',
    }));
  }
  const value = (column: ViewColumn, n: number): string | number | null => {
    const first = column.choices?.[0]?.value;
    const by: Record<ViewColumn['input'], string | number | null> = {
      text: null,
      long_text: null,
      number: n * 7,
      money: n * 1250,
      date: `2026-01-1${n}`,
      time: `1${n}:00`,
      date_time: `2026-01-1${n}T1${n}:00:00Z`,
      yes_no: n % 2,
      choice: first ?? null,
      many_choices: first === undefined ? null : JSON.stringify([first]),
      email: `sample${n}@example.com`,
      phone: `+31 20 000 000${n}`,
      link: `https://example.com/${n}`,
      file: `fil_sample${n}`,
    };
    return column.input === 'text' || column.input === 'long_text'
      ? `${column.label[language] ?? column.name} ${n}`
      : by[column.input];
  };
  return (draft.kind === 'form' ? [1] : numbers).map((n) =>
    Object.fromEntries(draft.columns.map((one) => [one.name, value(one, n)])),
  );
}
