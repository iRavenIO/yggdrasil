// Numbers of the meter. The service counts in 64 bits; a JavaScript number holds every whole number
// only up to 2^53 - 1, and reading JSON rounds a larger one before the page sees it. Such a number is
// found after it is read, and is never shown, because it would be shown wrong.
export const exact = (n: number) => Number.isSafeInteger(n);

/** A cost: two figures, and four where it is under one cent. A million credits are a dollar. */
export function dollars(credits: number, tooLarge: string): string {
  if (!exact(credits)) return tooLarge;
  const size = Math.abs(credits) / 1_000_000;
  const sign = credits < 0 ? '-' : '';
  if (size > 0 && size < 0.0001) return `${sign}<$0.0001`;
  const figures = size > 0 && size < 0.01 ? 4 : 2;
  const said = size.toLocaleString('en-US', {
    minimumFractionDigits: figures,
    maximumFractionDigits: figures,
  });
  return `${sign}$${said}`;
}

/**
 * A cost on the axis of a chart, where there is little room: $12.5K. It has the digits that the step
 * between two amounts needs, so no two read the same.
 */
export function dollarsShort(credits: number, step: number): string {
  const size = Math.abs(credits) / 1_000_000;
  const [unit, letter] =
    size >= 1e9 ? [1e9, 'B'] : size >= 1e6 ? [1e6, 'M'] : size >= 1e3 ? [1e3, 'K'] : [1, ''];
  // The logarithm of a tenth is not always whole.
  const needed = Math.max(0, -Math.floor(Math.log10(step / 1_000_000 / unit) + 1e-9));
  // Cents are written whole: $1.50, but $1.5K.
  const least = letter ? 0 : needed === 1 ? 2 : needed;
  const said = (size / unit).toLocaleString('en-US', {
    minimumFractionDigits: least,
    maximumFractionDigits: Math.max(least, needed),
  });
  return `${credits < 0 ? '-' : ''}$${said}${letter}`;
}

export const count = (n: number, tooLarge: string) => (exact(n) ? String(n) : tooLarge);
