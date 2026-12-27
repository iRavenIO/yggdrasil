// One value of a table: what kind it is, so that no value, an empty text and the text "NULL" look
// different, and at most its beginning.
import { useTranslation } from 'react-i18next';

import type { SqlValue } from '../../api/hooks/muninn';
import { bytes, cut, plain } from './names';

const most = 300;

/**
 * The beginning of a cell in a statement. A blob is never sent, and of a long text one character more
 * than is shown, so that a cut is known.
 */
export const partOf = (cell: string) =>
  `CASE typeof(${cell}) WHEN 'blob' THEN NULL WHEN 'text' THEN substr(${cell}, 1, ${most + 1}) ELSE ${cell} END`;

export interface CellProps {
  value: SqlValue;
  /** As SQLite names it, where it was asked for. */
  kind?: string | undefined;
  /** In bytes, where it was asked for. */
  size?: number | undefined;
}

export function Cell({ value, kind, size }: CellProps) {
  const { t, i18n } = useTranslation();
  const small = 'text-small text-text-muted';
  const said = (n: number) => bytes(n, i18n.language);
  if (kind === 'blob') {
    return <span className={small}>{t('page.data.cell.bytes', { size: said(size ?? 0) })}</span>;
  }
  if (value === null) return <span className={small}>{t('page.data.cell.none')}</span>;
  if (typeof value === 'object') {
    // Base64 writes three bytes with four signs.
    const { $blob: text } = value;
    const length = (text.length / 4) * 3 - (/=*$/.exec(text)?.[0].length ?? 0);
    return <span className={small}>{t('page.data.cell.bytes', { size: said(length) })}</span>;
  }
  if (typeof value === 'number') return <bdi>{String(value)}</bdi>;
  if (value === '') return <span className={small}>{t('page.data.cell.empty')}</span>;
  // Counted as the database counts them, and never over the whole of a long text.
  const beginning = [...value.slice(0, (most + 1) * 2)];
  const long = beginning.length > most;
  const text = plain(beginning.slice(0, most).join(''));
  return (
    <span className="flex min-w-0 flex-col">
      <bdi className="wrap-anywhere">{long ? `${text}…` : cut(text, most * 8)}</bdi>
      {long && (
        <span className={small}>
          {size === undefined
            ? t('page.data.cell.cut')
            : t('page.data.cell.cutOf', { size: said(size) })}
        </span>
      )}
    </span>
  );
}
