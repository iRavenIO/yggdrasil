import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

/**
 * A dialog that the address can open with new=1, for who may use it. The address loses it at once, so
 * that a reload or "back" does not open the dialog again.
 */
export function useAsked(may: boolean) {
  const [search, setSearch] = useSearchParams();
  const [open, setOpen] = useState(false);
  const asked = search.get('new') === '1';
  useEffect(() => {
    if (!asked) return;
    setSearch(
      (before) => {
        const next = new URLSearchParams(before);
        next.delete('new');
        return next;
      },
      { replace: true },
    );
    if (!may) return;
    // No control opened the dialog, so the heading is what gets the focus back.
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
    setOpen(true);
  }, [asked, may, setSearch]);
  return [open, setOpen] as const;
}
