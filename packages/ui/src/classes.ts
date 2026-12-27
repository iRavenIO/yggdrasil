// The classes that several components share.
export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** Long words wrap; a control grows with them. */
export const wrap = 'min-w-0 wrap-anywhere hyphens-manual';

/** What cannot be used now. */
export const off = 'disabled:cursor-not-allowed disabled:opacity-60';

// The outline of a field is line-control: border is for lines between rows and is too faint around an input.
export const control = `w-full min-w-0 min-h-control rounded-row border border-line-control bg-field px-3 py-1 text-field text-text transition-colors duration-fast placeholder:text-text-3 aria-invalid:border-danger ${off} ${focusRing}`;

/** What floats over the page: a menu, a list, a popover. */
export const floating =
  'z-50 max-w-full rounded-row border border-border bg-surface-raised text-text shadow-menu animate-appear';

/** A line of a list that floats. The list says which of its lines has the keyboard. */
export const listLine =
  'flex min-h-control cursor-pointer items-center gap-2 rounded-badge px-3 py-1 text-body';

/** A value that was chosen, with a button that takes it away. */
export const chip =
  'flex max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-quiet ps-3 text-body';

/** The one that is chosen of several places, tabs, ways to look or rows. It is never orange. */
export const chosen = 'bg-chosen font-semibold text-text';

export const label = `text-body font-semibold ${wrap}`;
export const errorText = `text-small text-danger ${wrap}`;
export const mutedText = `text-small text-text-muted ${wrap}`;
