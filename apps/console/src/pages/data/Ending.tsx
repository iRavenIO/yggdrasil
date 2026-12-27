// The end of a page: the one action that takes something away, with what is lost.
import type { ReactNode } from 'react';

export function Ending({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
      <p className="max-w-(--width-read) min-w-0 text-small text-text-muted">{text}</p>
      {children}
    </div>
  );
}
