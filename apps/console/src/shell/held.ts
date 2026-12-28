// Whether a page holds text that a person typed and that would be lost with the page.
const typed = new Set<HTMLElement>();
const guards = new Set<{ current: boolean }>();
const watching = new Set<() => void>();
/** Fields whose text only chooses what is shown. */
const passing = '[type="search"], [role="combobox"], [type="checkbox"], [type="radio"], select';
/** A form that filters or looks something up, and all that is in it. */
const filters = '[role="search"], [data-passing]';
/** The form, dialog or part of the page that was last sent or pressed in. */
let pressed: Element | undefined;

const press = ({ target }: Event) => {
  if (!(target instanceof Element)) return;
  // What is marked data-stays saves nothing, also where it stands in a part that is saved.
  const area = target.closest('form, [data-keeps], [role="dialog"]') ?? undefined;
  pressed = target.closest('[data-stays]') ? undefined : area;
};
// Some tests of the request run without a page.
if (typeof document !== 'undefined') {
  document.addEventListener('submit', press, true);
  document.addEventListener('click', press, true);
  document.addEventListener(
    'input',
    ({ target }) => {
      if (!(target instanceof HTMLElement)) return;
      if (target.matches(passing) || target.closest(filters)) return;
      for (const one of typed) if (!one.isConnected) typed.delete(one);
      typed.add(target);
    },
    true,
  );
  window.addEventListener('beforeunload', (event) => {
    if (holdsText()) event.preventDefault();
  });
}

const textOf = (one: HTMLElement) => ('value' in one ? String(one.value) : (one.textContent ?? ''));

/** What was typed there is saved, or the person said that it may go. */
export function forget(within: Element) {
  for (const one of typed) if (within.contains(one)) typed.delete(one);
}

/**
 * Said after the server took a change: what was typed in the form that was sent is kept now. A form
 * marked data-stays only tries something out, and keeps its text.
 */
export function saved() {
  if (pressed) forget(pressed);
}

/**
 * Remembers which form was sent, while a question of the console's own stands over it: what is pressed
 * there is not the form whose text the next answer saves. Returns how to go back to it.
 */
export function keepPressed() {
  const form = pressed;
  return () => {
    pressed = form;
  };
}

/** A page that knows of its own unsaved change says so here. Returns how to take it back. */
export function watchUnsaved(unsaved: { current: boolean }) {
  guards.add(unsaved);
  watching.forEach((tell) => tell());
  return () => {
    guards.delete(unsaved);
    watching.forEach((tell) => tell());
  };
}

export const watchGuards = (tell: () => void) => {
  watching.add(tell);
  return () => void watching.delete(tell);
};
export const guarded = () => guards.size > 0;

export function holdsText(within: ParentNode = document) {
  return (
    [...guards].some((one) => one.current) ||
    [...typed].some((one) => one.isConnected && within.contains(one) && textOf(one).trim() !== '')
  );
}
