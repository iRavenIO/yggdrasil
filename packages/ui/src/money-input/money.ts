// Dollars and credits. A credit is one millionth of a dollar.
// All of it is done on the digits of the text: no floating point.
const decimals = 6;

export type MoneyError = 'format' | 'negative' | 'decimals' | 'large';

export type Parsed = { credits: number | null; error: MoneyError | null };

export function parseDollars(text: string): Parsed {
  const fail = (error: MoneyError): Parsed => ({ credits: null, error });
  const trimmed = text.trim();
  if (trimmed === '') return { credits: null, error: null };
  const match = /^(-)?(\d*)(?:\.(\d*))?$/.exec(trimmed);
  const [, minus, whole = '', part = ''] = match ?? [];
  if (!match || whole + part === '') return fail('format');
  if (minus) return fail('negative');
  if (/[1-9]/.test(part.slice(decimals))) return fail('decimals');
  const credits = Number(whole + part.slice(0, decimals).padEnd(decimals, '0'));
  // Above this a JavaScript number no longer holds every whole number.
  return Number.isSafeInteger(credits) ? { credits, error: null } : fail('large');
}

/** Credits written as dollars, with two decimals at least. */
export function formatDollars(credits: number): string {
  if (!Number.isSafeInteger(credits)) return '';
  const digits = String(Math.abs(credits)).padStart(decimals + 1, '0');
  const part = digits.slice(-decimals).replace(/0+$/, '').padEnd(2, '0');
  return `${credits < 0 ? '-' : ''}${digits.slice(0, -decimals)}.${part}`;
}
