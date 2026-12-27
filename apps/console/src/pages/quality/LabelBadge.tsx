import type { ReactNode } from 'react';

/** The name of a label: a quiet ground, and no colour, as a label is no state. */
export function LabelBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center rounded-badge bg-quiet-hover px-2 py-(--space-half) font-mono text-small wrap-anywhere">
      {children}
    </span>
  );
}
