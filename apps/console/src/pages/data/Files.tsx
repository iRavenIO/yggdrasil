// The files of one space. The server lists them flat, by path: a folder here is the beginning of a
// path, and a place is a prefix, a kind and the trash or not. Where the member is stays in the memory
// of the page: a path is content, and an address is written into logs and histories.
import { Button, DataTable, Field, Input, Select } from '@iraven/odin-ui';
import type { DataTableProps } from '@iraven/odin-ui';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

import type { Place as Listed, SpaceFile } from '../../api/hooks/muninn';
import { Moment } from '../platform/Moment';
import { File } from './File';
import { readList, readMore, root } from './lists';
import { OfSpace } from './look';
import type { Listing, Look, Shelf } from './look';
import { bytes, folderOf, named, split } from './names';
import { NewNote } from './NewNote';
import { ReadAt } from './ReadAt';
import { Refused } from './why';

interface Place extends Listed {
  file?: SpaceFile;
}
const kinds = ['note', 'table', 'text', 'vectors', 'blob'];

/** Where the history says the member is, when it is this look that wrote it. */
function placeIn(state: unknown, visit: string): number {
  if (typeof state !== 'object' || state === null) return 0;
  if (!('visit' in state) || !('place' in state) || state.visit !== visit) return 0;
  return typeof state.place === 'number' ? state.place : 0;
}

export function useKindName() {
  const { t, i18n } = useTranslation();
  return (kind: string) =>
    i18n.exists(`page.data.kind.${kind}`) ? t(`page.data.kind.${kind}`) : named(kind, 40);
}

export interface FilesProps {
  space: string;
  /** What was read of the space. Who opens the space reads its first list. */
  shelf: Shelf;
  /** A look at a shared space is not recorded, and it may be changed. */
  shared: boolean;
  write: boolean;
  /** The member opened it with a press, so the focus goes to it. */
  focused?: boolean;
  /** What stands under the list, and not under an open file. */
  end?: ReactNode;
}

export function Files({ space, shelf, shared, write, focused = false, end }: FilesProps) {
  const { t } = useTranslation();
  const { lists } = shelf;
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const [visit] = useState(() => crypto.randomUUID());
  const [places, setPlaces] = useState<Place[]>([root]);
  const [making, setMaking] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const at = Math.min(placeIn(state, visit), places.length - 1);
  const place = places[at]!;
  // A file is opened from the list before it, which stays where it is and is not read again.
  const n = place.file ? at - 1 : at;
  const listed = places[n]!;

  // A filter keeps the focus on itself; every other way to a place takes it there.
  const stay = useRef(false);
  const before = useRef<Place>(undefined);
  /** How far down the list was when a file was opened from it. */
  const scrolled = useRef(0);
  useEffect(() => {
    const from = before.current;
    before.current = place;
    const kept = stay.current;
    stay.current = false;
    if (from === undefined) {
      if (focused) heading.current?.focus();
      return;
    }
    // A file takes the focus itself.
    if (kept || place.file) return;
    const id = from.file?.id;
    let tries = id === undefined ? 0 : 20;
    let frame = 0;
    const end = performance.now() + 2000;
    // A list that was hidden stands at its top again, and draws its rows once it is seen. So it is
    // put back where it was, and the button may come a little later. After some frames the heading has the
    // focus, for the file may be gone; a slow machine still finds its button, unless the reader went on.
    const find = () => {
      const box = list.current?.querySelector('[data-virtual]');
      if (box && id !== undefined && (tries >= 0 || box.scrollTop === 0))
        box.scrollTop = scrolled.current;
      const buttons = list.current?.querySelectorAll<HTMLElement>('[data-file]') ?? [];
      const button = [...buttons].find((one) => one.dataset['file'] === id);
      if (id !== undefined && button) button.focus();
      else if (tries > 0) {
        tries -= 1;
        frame = requestAnimationFrame(find);
      } else {
        if (tries === 0) heading.current?.focus();
        tries = -1;
        const waits = document.activeElement === heading.current && performance.now() < end;
        if (id !== undefined && waits) frame = requestAnimationFrame(find);
      }
    };
    find();
    return () => cancelAnimationFrame(frame);
    // Only the way from one place to the next moves the focus, not what is read there.
  }, [at]);

  const go = (next: Place, keepsFocus = false) => {
    scrolled.current = list.current?.querySelector('[data-virtual]')?.scrollTop ?? 0;
    stay.current = keepsFocus;
    setMaking(false);
    setPlaces([...places.slice(0, at + 1), next]);
    lists.forget((key) => Number(key) > at);
    if (!next.file) readList(lists, space, at + 1, next);
    void navigate({ pathname, search }, { state: { visit, place: at + 1 } });
  };
  const back = () => void navigate(-1);
  /** After a write of this page no list is true any more. The one that stands here is read again. */
  const refresh = () => {
    lists.forget();
    readList(lists, space, n, listed);
  };
  /** The file is another one now, by a write of this page. */
  const changed = (file: SpaceFile | undefined) => {
    refresh();
    if (!file) return back();
    setPlaces((all) => all.map((one) => (one.file?.id === file.id ? { ...one, file } : one)));
  };

  return (
    <OfSpace value={shelf}>
      <div ref={list} hidden={!!place.file} className="min-w-0">
        <List
          n={n}
          place={listed}
          look={lists.of(String(n))}
          head={heading}
          onGo={go}
          onRead={() => readList(lists, space, n, listed)}
          onMore={() => readMore(lists, space, n, listed)}
          actions={
            write &&
            !listed.trash && (
              <Button onClick={() => setMaking(true)} disabled={making}>
                {t('page.data.new.button')}
              </Button>
            )
          }
        >
          {making && (
            <NewNote
              space={space}
              folder={folderOf(listed.prefix)}
              onCancel={() => setMaking(false)}
              onMade={(file) => {
                refresh();
                go({ ...root, file });
              }}
            />
          )}
        </List>
        {end && <div className="mt-5">{end}</div>}
      </div>
      {place.file && (
        <File
          key={`${at} ${place.file.id}`}
          space={space}
          shared={shared}
          write={write}
          file={place.file}
          onBack={back}
          onChanged={changed}
        />
      )}
    </OfSpace>
  );
}

interface ListProps {
  /** Which place of the look this is. */
  n: number;
  place: Listed;
  look: Look<Listing>;
  head: React.RefObject<HTMLHeadingElement | null>;
  onGo: (place: Place, keepsFocus?: boolean) => void;
  onRead: () => void;
  onMore: () => void;
  actions: React.ReactNode;
  children: React.ReactNode;
}

const link =
  'cursor-pointer rounded-badge text-start underline-offset-2 hover:underline focus-visible:underline wrap-anywhere';

function List({ n, place, look, head, onGo, onRead, onMore, actions, children }: ListProps) {
  const { t, i18n } = useTranslation();
  const kindName = useKindName();
  const { prefix, kind, trash } = place;
  const { value, error, busy } = look;
  const files = value?.files ?? [];
  const more = value?.after !== undefined;
  const filtered = prefix !== '' || kind !== '';
  const title = prefix
    ? t(trash ? 'page.data.files.trashUnder' : 'page.data.files.under', { prefix: named(prefix) })
    : t(trash ? 'page.data.files.trash' : 'page.data.files.all');
  const number = (n: number) => n.toLocaleString(i18n.language);

  const columns: DataTableProps<SpaceFile>['columns'] = [
    {
      id: 'path',
      header: t('page.data.files.path'),
      cell: ({ row }) => {
        const file = row.original;
        const { folder, between, name, opens } = split(file.path, prefix);
        // A label holds the text that is seen, cut at the same place, or a voice cannot name it.
        const start = file.path.length - folder.length - between.length - name.length;
        const above = start > 0 ? named(file.path.slice(0, start)) : '';
        const path = above + named(folder) + named(between);
        return (
          <span className="flex min-w-0 flex-col">
            <bdi className="min-w-0 wrap-anywhere">
              {folder && (
                <button
                  type="button"
                  className={`${link} text-text-muted`}
                  aria-label={t('page.data.files.folder', { name: above + named(folder) })}
                  onClick={() => onGo({ prefix: opens, kind, trash })}
                >
                  {named(folder)}
                </button>
              )}
              {between && <span className="text-text-muted">{named(between)}</span>}{' '}
              <button
                type="button"
                data-file={file.id}
                className={`${link} font-medium text-link`}
                aria-label={t('page.data.files.open', { name: path + named(name) })}
                onClick={() => onGo({ prefix, kind, trash, file })}
              >
                {named(name)}
              </button>
            </bdi>
            <span className="text-small text-text-muted md:hidden">
              {t('page.data.files.line', { kind: kindName(file.kind) })}
            </span>
          </span>
        );
      },
    },
    {
      id: 'kind',
      header: t('page.data.files.kind'),
      lesser: true,
      cell: ({ row }) => kindName(row.original.kind),
    },
    {
      id: 'size',
      header: t('page.data.files.size'),
      align: 'end',
      cell: ({ row }) => bytes(row.original.size, i18n.language),
    },
    {
      id: 'at',
      header: t(trash ? 'page.data.files.deleted' : 'page.data.files.changed'),
      lesser: true,
      cell: ({ row }) => (
        <Moment at={(trash ? row.original.deleted_at : row.original.changed_at) ?? ''} />
      ),
    },
  ];

  return (
    <section aria-label={t('page.data.files.section')} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2
          ref={head}
          tabIndex={-1}
          className="min-w-0 font-display text-dialog font-bold wrap-anywhere"
        >
          <bdi>{title}</bdi>
        </h2>
        <span className="flex flex-wrap gap-2">
          {actions}
          <Button variant="quiet" loading={busy} onClick={onRead}>
            {t(value || busy ? 'page.data.files.again' : 'page.data.files.read')}
          </Button>
        </span>
      </div>
      {children}
      <Crumbs place={place} onGo={onGo} />
      <Filters place={place} onGo={onGo} />
      <div className="flex min-w-0 flex-wrap gap-x-1 text-small text-text-muted">
        <p role="status" className="empty:hidden">
          {files.length > 0 &&
            t(more ? 'page.data.files.first' : 'page.data.files.count', {
              count: files.length,
              n: number(files.length),
            })}
          {!value && !busy && t('page.data.files.unread')}
        </p>
        <ReadAt at={look.at} pages={value?.pages ?? 1} />
      </div>
      {(value || busy) && (
        <DataTable
          // Another place begins at its first row.
          key={`${n} ${prefix} ${kind} ${trash}`}
          columns={columns}
          rows={files}
          rowId={(file) => file.id}
          loading={busy}
          hasMore={more && error === undefined}
          onLoadMore={onMore}
          // Each page is a record, so it takes a press.
          loadAtEnd={false}
          empty={{
            ...(filtered && {
              text: t('page.data.files.noMatchText'),
              action: (
                <Button onClick={() => onGo({ prefix: '', kind: '', trash }, true)}>
                  {t('page.data.files.every')}
                </Button>
              ),
            }),
            title: t(
              filtered
                ? 'page.data.files.noMatch'
                : trash
                  ? 'page.data.files.trashEmpty'
                  : 'page.data.files.empty',
            ),
          }}
          labels={{
            table: title,
            loading: t('common.loading'),
            loadMore: t('common.loadMore'),
          }}
        />
      )}
      <Refused error={error} onRetry={value ? onMore : onRead} />
    </section>
  );
}

/** The folders above the place, each a button; the last levels when there are many. */
function Crumbs({ place, onGo }: { place: Listed; onGo: ListProps['onGo'] }) {
  const { t } = useTranslation();
  if (place.prefix === '' && place.kind === '' && !place.trash) return null;
  const parts = folderOf(place.prefix).split('/').slice(0, -1);
  const above = parts
    .map((name, n) => {
      const prefix = `${parts.slice(0, n + 1).join('/')}/`;
      const seen = named(`${name}/`, 60);
      return { prefix, seen, label: named(prefix.slice(0, -name.length - 1)) + seen };
    })
    .filter((one) => one.prefix !== place.prefix)
    .slice(-8);
  return (
    <nav aria-label={t('page.data.files.trail')}>
      <ol className="flex min-w-0 flex-wrap items-center gap-2 text-body">
        <li>
          <button
            type="button"
            className={`${link} text-link`}
            onClick={() => onGo({ prefix: '', kind: '', trash: false })}
          >
            {t('page.data.files.all')}
          </button>
        </li>
        {above.map((one) => (
          <li key={one.prefix} className="min-w-0">
            <button
              type="button"
              className={`${link} text-link`}
              aria-label={t('page.data.files.folder', { name: one.label })}
              onClick={() => onGo({ ...place, prefix: one.prefix })}
            >
              <bdi>{one.seen}</bdi>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Typing asks for nothing: each list of a user's space is a record that the user sees. */
function Filters({ place, onGo }: { place: Listed; onGo: ListProps['onGo'] }) {
  const { t } = useTranslation();
  const kindName = useKindName();
  const [typed, setTyped] = useState(place.prefix);
  const [of, setOf] = useState(place.prefix);
  if (of !== place.prefix) {
    setOf(place.prefix);
    setTyped(place.prefix);
  }
  return (
    <form
      data-passing
      className="flex min-w-0 flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (typed !== place.prefix) onGo({ ...place, prefix: typed }, true);
      }}
    >
      <Field label={t('page.data.files.begins')}>
        <Input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          dir="auto"
        />
      </Field>
      <Button type="submit">{t('page.data.files.show')}</Button>
      <Field label={t('page.data.files.kind')}>
        <Select
          value={place.kind || 'all'}
          onValueChange={(value) => onGo({ ...place, kind: value === 'all' ? '' : value }, true)}
          options={[
            { value: 'all', label: t('page.data.files.everyKind') },
            ...kinds.map((value) => ({ value, label: kindName(value) })),
          ]}
        />
      </Field>
      <Field label={t('page.data.files.where')}>
        <Select
          value={place.trash ? 'trash' : 'files'}
          onValueChange={(value) => onGo({ ...place, trash: value === 'trash' }, true)}
          options={[
            { value: 'files', label: t('page.data.files.inUse') },
            { value: 'trash', label: t('page.data.files.trash') },
          ]}
        />
      </Field>
    </form>
  );
}
