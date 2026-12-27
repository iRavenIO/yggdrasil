// A control that disappears when it is used, such as "Load more" with the last page, would drop the
// focus to the start of the page. It goes to the next control instead. A part that knows a better
// place gives the focus itself, and nothing is done here.
import { useEffect } from 'react';

const controls = 'a[href], button, input, select, textarea, [tabindex]';

function reachable(one: HTMLElement) {
  return one.tabIndex >= 0 && !one.matches(':disabled') && (one.checkVisibility?.() ?? true);
}

/** The first control after the place, or the last one before it, or the heading. */
function near(parent: Node, before: Node | null) {
  const main = document.querySelector('main');
  const all = [...(main?.querySelectorAll<HTMLElement>(controls) ?? [])].filter(reachable);
  const after = all.find((one) =>
    before
      ? before.compareDocumentPosition(one) === Node.DOCUMENT_POSITION_FOLLOWING
      : parent.compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  if (after) return after;
  const last = all.at(-1);
  if (last) return last;
  const heading = main?.querySelector<HTMLElement>('h1');
  heading?.setAttribute('tabindex', '-1');
  return heading;
}

export function useKeptFocus() {
  useEffect(() => {
    let used: HTMLElement | null = null;
    let page = '';
    let place: { parent: Node; before: Node | null } | undefined;

    const click = (event: MouseEvent) => {
      const one = document.activeElement as HTMLElement | null;
      // In the dialog that the control opened: when the control is gone at its end, the next one follows.
      if (used && (event.target as Element).closest('[role="dialog"], [role="alertdialog"]'))
        return;
      used = one?.closest('main') && one.contains(event.target as Node) ? one : null;
      page = window.location.pathname;
      place = undefined;
    };
    // A dialog that the control opened gives the focus back; another control of the page ends it.
    const focus = (event: FocusEvent) => {
      if (event.target === used || !(event.target as Element).closest('main')) return;
      used = null;
      place = undefined;
    };
    const watch = new MutationObserver((records) => {
      if (!used || used.isConnected) return;
      for (const record of records) {
        const lost: Node = place && !place.parent.isConnected ? place.parent : used;
        const holds = [...record.removedNodes].some((node) => node.contains(lost));
        if (holds) place = { parent: record.target, before: record.previousSibling };
        else if (place?.before && [...record.removedNodes].includes(place.before)) {
          place.before = record.previousSibling;
        }
      }
      // A new page gives the focus to its heading.
      if (page !== window.location.pathname) used = null;
      else if (place && document.activeElement === document.body) {
        const { parent, before } = place;
        place = undefined;
        // It is followed too: a table may draw the same control anew before it goes for good.
        used = near(parent, before) ?? null;
        used?.focus();
      }
    });
    document.addEventListener('click', click, true);
    document.addEventListener('focusin', focus);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('click', click, true);
      document.removeEventListener('focusin', focus);
      watch.disconnect();
    };
  }, []);
}
