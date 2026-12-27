import { TriangleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { Cell } from '../../api/hooks/huginn';
import { dollars, exact } from './amounts';

/** What is used of a ceiling: settled and held, two parts, each with its number as text. */
export function UseBar(props: {
  cell: Cell;
  warn: number;
  label: string;
  /** As wide as what it stands in. */
  wide?: boolean;
}) {
  const { cell, warn, label, wide = false } = props;
  const { t } = useTranslation();
  const tooLarge = t('page.meter.tooLarge');
  const { settled, held, limit_credits: limit } = cell;
  const words = t('page.ceilings.use', {
    settled: dollars(settled, tooLarge),
    held: dollars(held, tooLarge),
    limit: dollars(limit, tooLarge),
  });
  if (![settled, held, limit].every(exact)) return <bdi>{words}</bdi>;
  // The sum of two safe integers may not be one.
  const used = BigInt(settled) + BigInt(held);
  const full = used >= BigInt(limit);
  const warned = used * 100n >= BigInt(limit) * BigInt(warn);
  // The widths are for the eye only.
  const share = (n: number) => (limit > 0 ? Math.min(100, (n / limit) * 100) : n > 0 ? 100 : 0);
  const first = share(settled);
  return (
    <div className={`flex ${wide ? 'w-full max-w-full' : 'w-full md:w-(--width-popover) max-w-full'} flex-col gap-1`}>
      <div
        role="img"
        aria-label={`${label}: ${words}`}
        className="flex h-2 w-full overflow-hidden rounded-full bg-border"
      >
        <span
          data-part="settled"
          className={full ? 'bg-danger' : warned ? 'bg-warning' : 'bg-data-1'}
          style={{ inlineSize: `${first}%` }}
        />
        {held > 0 && (
          // At least 4 px, so that it can be seen.
          <span
            data-part="held"
            className="min-w-1 shrink-0 border-s border-card bg-data-3"
            style={{ inlineSize: `${Math.min(100 - first, share(held))}%` }}
          />
        )}
      </div>
      <bdi className="text-small">{words}</bdi>
      {(full || warned) && (
        <span
          className={`flex items-center gap-1 text-small ${full ? 'text-danger' : 'text-warning'}`}
        >
          {full ? (
            <X aria-hidden strokeWidth={3} className="size-3 shrink-0" />
          ) : (
            <TriangleAlert aria-hidden className="size-3 shrink-0" />
          )}
          {t(full ? 'page.ceilings.full' : 'page.ceilings.warned')}
        </span>
      )}
    </div>
  );
}
