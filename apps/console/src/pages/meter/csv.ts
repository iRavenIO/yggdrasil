// A CSV made in the page. A spreadsheet runs a cell that begins with one of these as a formula.
const risky = /^[=+\-@\t\r\n]/;

export function csvCell(value: string): string {
  const safe = risky.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const csv = (rows: string[][]) =>
  rows.map((row) => `${row.map(csvCell).join(',')}\r\n`).join('');

/** Hands a file to the browser; a text is a CSV. The address it makes for it holds no data. */
export function download(name: string, file: string | Blob) {
  const url = URL.createObjectURL(
    typeof file === 'string' ? new Blob([file], { type: 'text/csv;charset=utf-8' }) : file,
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
