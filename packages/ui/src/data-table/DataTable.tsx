import { say } from '../say';
import {
  tableFeatures,
  useTable,
  type ColumnDef as TanStackColumnDef,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from 'lucide-react';
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../button/Button';
import { Checkbox } from '../checkbox/Checkbox';
import { focusRing } from '../classes';
import { useFrame } from '../card/in-card';
import { cn } from '../cn';
import { EmptyState } from '../empty-state/EmptyState';
import { ErrorState, type ErrorStateProps } from '../error-state/ErrorState';
import { Part } from '../section/Part';
import { Popover } from '../popover/Popover';
import { Skeleton } from '../skeleton/Skeleton';

const features = tableFeatures({});

/** A TanStack column definition with what the table itself needs to know. */
export type ColumnDef<T extends object> = TanStackColumnDef<typeof features, T> & {
  id: string;
  header: string;
  /** Given to onSortChange; a column without one cannot be sorted. */
  sortKey?: string;
  align?: 'start' | 'center' | 'end';
  width?: number | string;
  hideable?: boolean;
  /** Hidden until it is chosen. Only for a column that is hideable. */
  offAtFirst?: boolean;
  /** Left out on a narrow screen. Say it under the first column there. */
  lesser?: boolean;
  /**
   * Its place on the card that a row becomes on a narrow screen: the title (the first column, if none
   * says so), the state at the right of it, plain without its name, or left out. Else its name stands
   * before the value.
   */
  /** Long text: one line, cut to the room there is. The whole is its tooltip, and is written out while the row or the cell has the focus. 'first': where room is short this one gives way before the others. 'last': it keeps the room of a usual name of a person. 'lines': a name, on two lines at most. */
  cut?: boolean | 'first' | 'last' | 'lines';
  /** Left out between the medium and the large width, where the outcome and the numbers need the room. */
  wideOnly?: boolean | 'wide';
  onCard?: 'title' | 'state' | 'plain' | 'end' | 'hidden';
};

export interface Sort {
  key: string;
  dir: 'asc' | 'desc';
}

export interface DataTableProps<T extends object> {
  columns: ColumnDef<T>[];
  rows: T[];
  rowId: (row: T) => string;
  loading?: boolean;
  /** What the client of the API throws has these fields. */
  error?: ErrorStateProps['error'];
  /** `error`, `onRetry` and the words of the error in one, for a page that has them together. */
  failure?: ErrorStateProps | undefined;
  /** Asks again for what could not be read. */
  onRetry?: () => void;
  onRowOpen?: (row: T) => void;
  /** Paging by cursor: "load more" at the end and on reaching it. */
  hasMore?: boolean;
  onLoadMore?: () => void;
  /** False: only the button loads more, for a list where each page is recorded or costs something. */
  loadAtEnd?: boolean;
  sort?: Sort;
  onSortChange?: (sort: Sort) => void;
  selection?: { selected: Set<string>; onChange: (selected: Set<string>) => void };
  empty: { title: string; text?: string; action?: ReactNode };
  /** Remembers the chosen columns in localStorage. */
  storageKey?: string;
  /** Where the page wants the button that chooses the columns, in place of above the table. */
  chooserIn?: HTMLElement | null;
  labels?: {
    table?: string;
    loading?: string;
    loadMore?: string;
    /** Said under a frame that holds more rows than it shows. */
    part?: (shown: number, all: number, more: boolean) => string;
    showAll?: string;
    showFewer?: string;
    columns?: string;
    selectAll?: string;
    selectRow?: (id: string) => string;
    error?: ErrorStateProps['labels'];
  };
}

const aligned = { start: 'text-start', center: 'text-center', end: 'text-end tabular-nums' };
const cellClass =
  'h-(--table-row-height) px-3 py-1 align-middle md:max-wide:px-2 md:first:ps-4 md:last:pe-4';
const bodyCell = `${cellClass} border-t border-border max-md:h-auto max-md:border-0 max-md:p-0 max-md:text-start`;
// The roles stand in the table too: a browser forgets what a table is when it is drawn as cards.
// A card: the title and the state at the right of it, or under a title that needs the width; then a new
// line for the rest.
const cardClass =
  "max-md:flex max-md:flex-wrap max-md:items-start max-md:gap-x-3 max-md:gap-y-1 max-md:before:order-3 max-md:before:basis-full max-md:before:content-['']";
const ownCard = 'max-md:rounded-card max-md:border max-md:border-border max-md:bg-card max-md:p-3';
// In a card already: a line between the rows.
const inCard = 'max-md:border-t max-md:border-border max-md:py-3';
const cardCell = {
  title: 'max-md:order-1 max-md:max-w-full max-md:grow max-md:font-semibold',
  state: 'max-md:order-2 max-md:ms-auto max-md:max-w-full',
  plain: 'max-md:order-4 max-md:max-w-full max-md:text-text-muted',
  /** As plain, at the end of its line. */
  end: 'max-md:order-4 max-md:min-w-7 max-md:flex-1 max-md:text-end! max-md:text-text-muted',
  hidden: 'max-md:hidden',
  named:
    'max-md:order-5 max-md:flex max-md:basis-full max-md:justify-between max-md:gap-3 max-md:text-end! max-md:before:shrink-0 max-md:before:text-text-muted max-md:before:content-[attr(data-label)]',
};
const box = `size-4 cursor-pointer accent-primary-on-surface ${focusRing}`;

// Inside the row: the frame of the table would hide both ends of a line around it.
const rowRing =
  'focus-visible:rounded-row focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

const cutWidth = (cut?: boolean | 'first' | 'last' | 'lines') =>
  cut === 'lines'
    ? 'md:max-w-(--width-field) md:min-w-(--width-state) wide:min-w-(--width-search)'
    : cut === 'first'
      ? 'md:w-1/8 md:max-w-0 md:min-w-8 wide:w-1/6'
      : cut === 'last'
        ? 'md:w-1/4 md:max-w-0 md:min-w-(--width-state)'
        : cut && 'md:w-1/4 md:max-w-0 md:min-w-8';

const narrowOut = (from?: boolean | 'wide') =>
  from === 'wide' ? 'md:max-wide:hidden' : from && 'md:max-lg:hidden';

/** The tooltip of a text that is cut, and none for one that is whole. */
const sayWhole = ({ currentTarget: at }: PointerEvent<HTMLElement>) => {
  if (at.scrollWidth > at.clientWidth || at.scrollHeight > at.clientHeight)
    at.title = at.textContent;
  else at.removeAttribute('title');
};

/**
 * What a cell shows. The function of a column is called and not mounted as a component: pages make
 * their columns anew each time, and a new component would take the focus and the state of every
 * control in the table with it. So a cell has no hooks of its own; an element in it may.
 */
const drawn = <C,>(cell: string | ((context: C) => ReactNode) | undefined, context: C) =>
  typeof cell === 'function' ? cell(context) : cell;

const mostAtOnce = 500;
const partWords = (shown: number, all: number, more: boolean) =>
  say('{{shown}} of {{all}} rows', { shown, all: `${all}${more ? '+' : ''}` });

function readHidden(key: string | undefined, atFirst: string[]): string[] {
  if (!key) return atFirst;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : atFirst;
  } catch {
    return atFirst;
  }
}

export function DataTable<T extends object>({
  columns,
  rows,
  rowId,
  loading = false,
  failure,
  error = failure?.error,
  onRetry = failure?.onRetry,
  onRowOpen,
  hasMore = false,
  onLoadMore,
  loadAtEnd = true,
  sort,
  onSortChange,
  selection,
  empty,
  storageKey,
  chooserIn,
  labels,
}: DataTableProps<T>) {
  const [hidden, setHidden] = useState(() =>
    readHidden(
      storageKey,
      columns.filter((column) => column.offAtFirst).map((column) => column.id),
    ),
  );
  const shown = columns.filter((column) => !(column.hideable && hidden.includes(column.id)));
  const table = useTable({ features, columns: shown, data: rows, getRowId: rowId });
  const model = table.getRowModel().rows;

  const scroller = useRef<HTMLDivElement>(null);
  const token = (name: string) =>
    (scroller.current && parseInt(getComputedStyle(scroller.current).getPropertyValue(name), 10)) ||
    0;
  const estimate = () => token('--table-row-height') || 48;
  const between = token('--table-row-gap');
  const virtual = useVirtualizer({
    count: model.length,
    getScrollElement: () => scroller.current,
    estimateSize: estimate,
    gap: between,
    // A row that has not been laid out has no height; its estimate stands for it.
    measureElement: (element) => element.getBoundingClientRect().height || estimate(),
    getItemKey: (index) => model[index]!.id,
    overscan: 10,
  });
  const items = virtual.getVirtualItems();
  // The gap beside the empty row stands in the list already.
  const before = Math.max(0, (items[0]?.start ?? 0) - between);
  // Until it is measured no row is drawn. The height of all of them then stands in their place: a list
  // of cards has no head that would give it one, and without a height it would stay empty.
  const after = Math.max(0, virtual.getTotalSize() - (items[items.length - 1]?.end ?? 0) - between);

  // The frame ends on the line of a row. Its limit is a height of the design, so a row that does not
  // fit whole under it waits below the end. In the middle of the list the frame keeps its height.
  const [fit, setFit] = useState<number>();
  const [seen, setSeen] = useState<number>();
  const [wanted, setWhole] = useState(false);
  // So many rows at once would make the page slow: those are read in the frame.
  const whole = wanted && rows.length <= mostAtOnce;
  const height = virtual.getTotalSize();
  useLayoutEffect(() => {
    const at = scroller.current;
    if (!at || at.scrollTop > 0) return;
    if (whole) return setFit(undefined);
    const room = parseFloat(getComputedStyle(at).maxHeight) - (at.offsetHeight - at.clientHeight);
    const ends = [...at.querySelectorAll<HTMLElement>('tr[data-index]')].map(
      (row) => row.offsetTop + row.offsetHeight,
    );
    const all = at.querySelector('table')?.offsetHeight ?? 0;
    const inside = ends.filter((end) => end <= room);
    const last = Math.max(0, ...inside);
    setSeen(all > room && last > 0 ? inside.length : undefined);
    setFit(all > room && last > 0 ? last + at.offsetHeight - at.clientHeight : undefined);
  }, [height, model.length, shown.length, items.length, whole]);

  // Reaching the end asks once for each length of the list; the button may ask again.
  const asked = useRef(-1);
  const reached = () => {
    const at = scroller.current;
    if (!loadAtEnd || !at || !hasMore || loading || error || asked.current === rows.length) return;
    // A table that a page hides has no height, which is not its end. jsdom does not know the question.
    if ('checkVisibility' in at && !at.checkVisibility()) return;
    // Seen again, it has no rows for a moment: the end is where the last row is drawn.
    if (items[items.length - 1]?.index !== model.length - 1) return;
    if (at.scrollTop + at.clientHeight < at.scrollHeight - 1) return;
    asked.current = rows.length;
    onLoadMore?.();
  };

  const choose = (id: string, visible: boolean) => {
    const next = visible ? hidden.filter((other) => other !== id) : [...hidden, id];
    setHidden(next);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The choice then lasts as long as the page.
    }
  };

  const chosen = rows.filter((row) => selection?.selected.has(rowId(row))).length;
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selection?.selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    selection?.onChange(next);
  };

  // A press on a control inside a row does that control's work and does not open the row.
  const open = (row: T) => (event: MouseEvent) => {
    if ((event.target as Element).closest('a, button, input, label, select, textarea')) return;
    onRowOpen?.(row);
  };
  const keys = (row: T) => (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.target !== event.currentTarget) return;
    const at = event.currentTarget;
    if (event.key === 'Enter') onRowOpen?.(row);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const next = event.key === 'ArrowDown' ? at.nextElementSibling : at.previousElementSibling;
      if (next instanceof HTMLElement && next.tabIndex === 0) next.focus();
    } else return;
    event.preventDefault();
  };

  const loadingWord = labels?.loading ?? say('Loading');
  const hideable = columns.filter((column) => column.hideable);
  // The first column names the row, if no column says that it does.
  const title = shown.some((column) => column.onCard === 'title')
    ? -1
    : shown.findIndex((column) => !column.lesser && column.onCard === undefined);
  const span = shown.length + (selection ? 1 : 0);

  let note: ReactNode = null;
  if (rows.length === 0) {
    if (error) note = null;
    else if (loading) {
      note = <Skeleton shape="table" label={loadingWord} />;
    } else {
      note = (
        <EmptyState
          title={empty.title}
          {...(empty.text && { text: empty.text })}
          action={empty.action}
        />
      );
    }
  }

  const frame = useFrame();
  const chooser = hideable.length > 0 && (
    <Popover
      align="end"
      label={labels?.columns ?? say('Columns')}
      trigger={
        <Button
          title={labels?.columns ?? say('Columns')}
          {...(chooserIn !== undefined && { className: 'md:max-wide:gap-0! md:max-wide:px-2!' })}
          icon={<Columns3 aria-hidden className="size-4 shrink-0" />}
        >
          {/* In the row of a page the sign alone has to do where there is little room. */}
          <span className={chooserIn === undefined ? undefined : 'md:max-wide:sr-only'}>
            {labels?.columns ?? say('Columns')}
          </span>
        </Button>
      }
    >
      <div className="flex min-w-0 flex-col gap-2">
        {hideable.map((column) => (
          <Checkbox
            key={column.id}
            label={column.header}
            checked={!hidden.includes(column.id)}
            onCheckedChange={(on) => choose(column.id, on === true)}
          />
        ))}
      </div>
    </Popover>
  );

  return (
    <div className="flex min-w-0 flex-col gap-2 text-body text-text">
      {chooserIn === undefined
        ? chooser && <div className="flex justify-end">{chooser}</div>
        : chooserIn && createPortal(chooser, chooserIn)}
      {(rows.length > 0 || (!error && loading)) && (
        <div
          ref={scroller}
          data-virtual
          role="region"
          aria-label={labels?.table ?? say('Table')}
          aria-busy={loading || undefined}
          tabIndex={0}
          onScroll={reached}
          style={{ height: fit }}
          className={cn(
            'min-w-0 overflow-auto',
            !whole && 'max-h-(--height-editor) md:max-h-(--height-table)',
            // The table is one card, on a phone each row is.
            frame && !note
              ? 'rounded-card md:border md:border-border md:bg-card md:[--ground:var(--color-card)]'
              : note
                ? 'rounded-row'
                : 'md:-mx-4',
            focusRing,
          )}
        >
          {note ?? (
            <table
              role="table"
              aria-label={labels?.table ?? say('Table')}
              aria-rowcount={hasMore ? -1 : rows.length + 1}
              className="w-full border-separate border-spacing-0 max-md:block"
            >
              <thead
                role="rowgroup"
                className="sticky top-0 z-10 bg-(--ground) text-small text-text-muted max-md:static max-md:block"
              >
                <tr
                  role="row"
                  aria-rowindex={1}
                  className="max-md:flex max-md:flex-wrap max-md:gap-3 max-md:has-[button,input]:pb-2"
                >
                  {selection && (
                    <th
                      role="columnheader"
                      scope="col"
                      className={cn(
                        cellClass,
                        'w-7 text-start max-md:flex max-md:min-h-control max-md:w-auto max-md:items-center max-md:p-1',
                      )}
                    >
                      <input
                        type="checkbox"
                        className={box}
                        aria-label={labels?.selectAll ?? say('Select all rows')}
                        checked={chosen === rows.length}
                        ref={(element) => {
                          if (element) element.indeterminate = chosen > 0 && chosen < rows.length;
                        }}
                        onChange={(event) => toggle(rows.map(rowId), event.target.checked)}
                      />
                    </th>
                  )}
                  {shown.map((column) => {
                    const key = column.sortKey;
                    const dir = key !== undefined && sort?.key === key ? sort.dir : undefined;
                    const Icon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ArrowUpDown;
                    return (
                      <th
                        key={column.id}
                        role="columnheader"
                        scope="col"
                        aria-sort={
                          dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined
                        }
                        style={{ width: column.width }}
                        className={cn(
                          cellClass,
                          'font-semibold max-md:h-auto max-md:w-auto! max-md:p-0',
                          aligned[column.align ?? 'start'],
                          column.lesser && 'max-md:hidden',
                          narrowOut(column.wideOnly),
                          key === undefined && 'max-md:sr-only',
                        )}
                      >
                        {key === undefined ? (
                          <span
                            className={cn(
                              'wrap-break-word md:whitespace-nowrap',
                              column.cut && column.cut !== 'first' && 'md:inline-block md:min-w-7',
                            )}
                          >
                            {column.header}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onSortChange?.({ key, dir: dir === 'asc' ? 'desc' : 'asc' })
                            }
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1 rounded-badge hover:text-text max-md:min-h-control',
                              focusRing,
                            )}
                          >
                            <span className="wrap-break-word md:whitespace-nowrap">
                              {column.header}
                            </span>
                            <Icon aria-hidden className="size-4 shrink-0" />
                          </button>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody
                role="rowgroup"
                className="max-md:flex max-md:flex-col max-md:gap-(--table-row-gap)"
              >
                {before > 0 && (
                  <tr aria-hidden>
                    <td colSpan={span} style={{ height: before }} />
                  </tr>
                )}
                {items.map((item) => {
                  const row = model[item.index]!;
                  const selected = selection?.selected.has(row.id);
                  return (
                    <tr
                      key={row.id}
                      role="row"
                      ref={virtual.measureElement}
                      data-index={item.index}
                      aria-rowindex={item.index + 2}
                      tabIndex={onRowOpen ? 0 : undefined}
                      onClick={onRowOpen ? open(row.original) : undefined}
                      onKeyDown={onRowOpen ? keys(row.original) : undefined}
                      className={cn(
                        cardClass,
                        frame ? ownCard : inCard,
                        'transition-colors duration-fast hover:bg-quiet',
                        onRowOpen && `cursor-pointer active:bg-quiet-pressed ${rowRing}`,
                        selected && 'bg-chosen',
                      )}
                    >
                      {selection && (
                        <td
                          role="cell"
                          className={cn(bodyCell, 'max-md:order-first max-md:basis-full')}
                        >
                          <input
                            type="checkbox"
                            className={box}
                            aria-label={
                              labels?.selectRow?.(row.id) ??
                              say('Select row {{row}}', { row: row.id })
                            }
                            checked={selected}
                            onChange={(event) => toggle([row.id], event.target.checked)}
                          />
                        </td>
                      )}
                      {row.getAllCells().map((cell, at) => (
                        <td
                          key={cell.id}
                          role="cell"
                          data-label={shown[at]!.header}
                          className={cn(
                            bodyCell,
                            'wrap-anywhere',
                            aligned[shown[at]!.align ?? 'start'],
                            shown[at]!.align === 'end' && 'tabular-nums',
                            cutWidth(shown[at]!.cut),
                            narrowOut(shown[at]!.wideOnly),
                            cardCell[shown[at]!.onCard ?? (at === title ? 'title' : 'named')],
                            shown[at]!.lesser && 'max-md:hidden',
                          )}
                        >
                          {/* As wide as what it holds, up to a bound: a long value wraps there and
                              does not leave the column one letter wide. The table scrolls. */}
                          <div
                            {...(shown[at]!.cut && { onPointerEnter: sayWhole })}
                            className={cn(
                              'max-md:w-auto max-md:max-w-full',
                              shown[at]!.cut &&
                                shown[at]!.onCard !== 'end' &&
                                'max-md:line-clamp-2',
                              shown[at]!.onCard === 'end' && 'max-md:truncate',
                              shown[at]!.cut === 'lines'
                                ? 'line-clamp-2'
                                : shown[at]!.cut
                                  ? 'md:truncate md:focus-within:whitespace-normal md:[tr:focus-visible_&]:whitespace-normal'
                                  : 'inline-block w-max max-w-(--width-cell) align-middle',
                            )}
                          >
                            {drawn(cell.column.columnDef.cell, cell.getContext())}
                          </div>
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {after > 0 && (
                  <tr aria-hidden>
                    <td colSpan={span} style={{ height: after }} />
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
      {seen !== undefined && seen < model.length && (
        <Part
          words={(labels?.part ?? partWords)(seen, model.length, hasMore)}
          whole={whole}
          {...(model.length <= mostAtOnce && {
            onWhole: (to: boolean) => {
              if (scroller.current) scroller.current.scrollTop = 0;
              setWhole(to);
            },
          })}
          labels={{ all: labels?.showAll, fewer: labels?.showFewer }}
        />
      )}
      {rows.length === 0 && !loading && note && <div className={frame}>{note}</div>}
      {error && (
        <ErrorState
          error={error}
          {...(onRetry && { onRetry, retrying: loading })}
          {...(failure?.labels && { labels: failure.labels })}
          {...(labels?.error && { labels: labels.error })}
        />
      )}
      {hasMore && rows.length > 0 && (
        <div className="flex justify-center">
          <Button
            loading={loading}
            onClick={() => {
              asked.current = rows.length;
              onLoadMore?.();
            }}
            labels={{ loading: loadingWord }}
          >
            {labels?.loadMore ?? say('Load more')}
          </Button>
        </div>
      )}
    </div>
  );
}
