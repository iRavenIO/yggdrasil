import { Direction } from 'radix-ui';
import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

const read = () => (document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr');

function watch(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ['dir'] });
  return () => observer.disconnect();
}

/**
 * Gives every component of Radix below it the direction of the document. Radix sets a direction of
 * its own, so without this a tab list, a menu or a slider stays left to right. Used once, around
 * the application.
 */
export function DocumentDirection({ children }: { children: ReactNode }) {
  const direction = useSyncExternalStore(watch, read);
  return <Direction.Provider dir={direction}>{children}</Direction.Provider>;
}
