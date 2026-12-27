// What the page reads of a space. Every read of a user's space is a record that the user sees, so
// this file is the only way to make one: `run`, which a press calls. Nothing here asks by itself: no
// timer, no focus, no network that is back, no component that is drawn again. What was read stays
// until the look at the space ends.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { FileVersion, SpaceFile, SqlRows, TableSchema } from '../../api/hooks/muninn';
import type { Read } from './text';
import { closes } from './why';

/** How one thing stands: being read, read, refused, or none of these: not read. */
export interface Look<T> {
  busy: boolean;
  value?: T;
  error?: unknown;
  /** When the first part of the value was read. */
  at?: Date;
}

type Work<T> = (signal: AbortSignal) => Promise<T>;

export interface Looks<T> {
  of: (key: string) => Look<T>;
  /**
   * Ends the look at this key before it, takes its answer away and asks. With `more` the answer
   * stays, also when the next part is refused, and the work gives the whole of it.
   */
  run: (key: string, work: Work<T>, more?: boolean) => Promise<T | undefined>;
  /** Takes away what was read, and ends what is being read, under these keys. */
  forget: (which?: (key: string) => boolean) => void;
}

const unread: Look<never> = { busy: false };

/** Looks by a key of their own, each with its own answer. `lost` hears that the space is closed. */
export function useLooks<T>(lost: (error: unknown) => void): Looks<T> {
  const [all, setAll] = useState<ReadonlyMap<string, Look<T>>>(new Map());
  // The same as it will be drawn, for what is asked before that.
  const now = useRef(all);
  const running = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const ends = running.current;
    return () => ends.forEach((one) => one.abort());
  }, []);

  const change = useCallback((by: (next: Map<string, Look<T>>) => void) => {
    const next = new Map(now.current);
    by(next);
    now.current = next;
    setAll(next);
  }, []);

  const run = useCallback(
    async (key: string, work: Work<T>, more = false): Promise<T | undefined> => {
      running.current.get(key)?.abort();
      const mine = new AbortController();
      running.current.set(key, mine);
      const { value: before, at } = (more && now.current.get(key)) || unread;
      const kept = { ...(before !== undefined && { value: before }), ...(at && { at }) };
      change((next) => next.set(key, { ...kept, busy: true }));
      try {
        const value = await work(mine.signal);
        if (mine.signal.aborted) return undefined;
        change((next) => next.set(key, { busy: false, value, at: at ?? new Date() }));
        return value;
      } catch (error) {
        if (mine.signal.aborted) return undefined;
        change((next) => next.set(key, { ...kept, busy: false, error }));
        if (closes(error)) lost(error);
        return undefined;
      }
    },
    [change, lost],
  );

  const forget = useCallback(
    (which: (key: string) => boolean = () => true) => {
      for (const [key, one] of running.current) if (which(key)) one.abort();
      change((next) => {
        for (const key of [...next.keys()]) if (which(key)) next.delete(key);
      });
    },
    [change],
  );

  return useMemo(() => ({ of: (key) => all.get(key) ?? unread, run, forget }), [all, run, forget]);
}

/** The files of one place, as far as they were read. */
export interface Listing {
  files: SpaceFile[];
  pages: number;
  /** Where the next page begins, when there is one. */
  after?: string;
}

/** A page of the rows of one table. */
export interface RowsRead {
  /** Which table of the file, by its place. */
  table: number;
  /** The first column and the first row, from 0. */
  column: number;
  row: number;
  answer: SqlRows;
}

/** All that is read of one space, for as long as it is open on the page. */
export interface Shelf {
  lists: Looks<Listing>;
  texts: Looks<Read>;
  versions: Looks<FileVersion[]>;
  tables: Looks<TableSchema[]>;
  rows: Looks<RowsRead>;
  lost: (error: unknown) => void;
  /** Ends the look at the space: nothing of it is left. */
  close: () => void;
}

/** `onLost` hears that the server closed the space. By then nothing that was read is left. */
export function useShelf(onLost: (error: unknown) => void): Shelf {
  const ending = useRef<() => void>(() => {});
  const lost = useCallback(
    (error: unknown) => {
      ending.current();
      onLost(error);
    },
    [onLost],
  );
  const lists = useLooks<Listing>(lost);
  const texts = useLooks<Read>(lost);
  const versions = useLooks<FileVersion[]>(lost);
  const tables = useLooks<TableSchema[]>(lost);
  const rows = useLooks<RowsRead>(lost);
  const close = () => {
    for (const { forget } of [lists, texts, versions, tables, rows]) forget();
  };
  useEffect(() => {
    ending.current = close;
  });
  return { lists, texts, versions, tables, rows, lost, close };
}

/** The key of what was read of one version of a file. */
export const keyOf = (file: SpaceFile) =>
  `${file.id} ${file.version} ${file.deleted_at === null ? 'here' : 'trash'}`;

/** The shelf of the space that the page shows. */
export const OfSpace = createContext<Shelf | undefined>(undefined);

export function useSpaceShelf(): Shelf {
  const shelf = useContext(OfSpace);
  if (!shelf) throw new Error('no space is open');
  return shelf;
}

/** One look that nobody comes back to: it ends with the part of the page that made it. */
export function useLook<T>() {
  const { lost } = useSpaceShelf();
  const looks = useLooks<T>(lost);
  return {
    ...looks.of(''),
    run: (work: (signal: AbortSignal) => Promise<T>) => looks.run('', work),
    clear: () => looks.forget(),
  };
}
