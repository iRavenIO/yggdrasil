// Which rows of a long list are in view. Rows have one height, that of a table row.
import { useCallback, useState } from 'react';
import type { UIEvent } from 'react';

const OVERSCAN = 8;
/** Used where nothing was laid out yet. */
const VIEW = 480;
const ROW = 48;

/** With `whole` nothing is left out: for a list that is not scrolled in a frame of its own. */
export function useWindow(count: number, whole = false) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [top, setTop] = useState(0);
  const height =
    (element && parseInt(getComputedStyle(element).getPropertyValue('--table-row-height'), 10)) ||
    ROW;
  const view = element?.clientHeight || VIEW;
  const first = whole ? 0 : Math.max(0, Math.min(count - 1, Math.floor(top / height)) - OVERSCAN);
  const last = whole ? count : Math.min(count, Math.ceil((top + view) / height) + OVERSCAN);
  const reveal = useCallback(
    (index: number) => {
      if (!element || index < 0) return;
      const now = element.scrollTop;
      const next = Math.max(Math.min(now, index * height), (index + 1) * height - view);
      if (next === now) return;
      element.scrollTop = next;
      setTop(next);
    },
    [element, height, view],
  );
  return {
    ref: setElement,
    onScroll: (event: UIEvent<HTMLDivElement>) => setTop(event.currentTarget.scrollTop),
    first,
    last,
    before: first * height,
    after: Math.max(0, count - last) * height,
    reveal,
  };
}
