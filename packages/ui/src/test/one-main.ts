/**
 * The main buttons that a person sees at once: those of the dialog that is open, or those of the page.
 * There is one main action in a view, so more than one here is a mistake.
 */
export function mainButtons(root: ParentNode): Element[] {
  const dialogs = root.querySelectorAll('[role="dialog"], [role="alertdialog"]');
  const view = dialogs[dialogs.length - 1] ?? root;
  return [...view.querySelectorAll('[data-main]')];
}
