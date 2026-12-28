// The lines of the dialog that asks for a proof. They name what differs from what is there now, also
// what goes away: a list is sent whole, and what is missing from it would otherwise not be seen.
import type { TFunction } from 'i18next';

import type { Change } from './useProof';

/**
 * The line for a field that is sent with another value than it had, also when it is now empty. For a
 * new thing `before` is undefined, and every field is named.
 */
export const changed = (label: string, before: string | undefined, after: string): Change[] =>
  before === after ? [] : [{ label, value: after }];

/** Whether two lists hold the same entries. Where the order means nothing, another order is no change. */
export const sameEntries = (before: string[], after: string[]) =>
  before.every((one) => after.includes(one)) && after.every((one) => before.includes(one));

/** The same for a list: what is added and what is removed. */
export function changedList(
  t: TFunction,
  label: string,
  before: string[] | undefined,
  after: string[],
): Change[] {
  if (!before) return [{ label, value: after.join(', ') }];
  const added = after.filter((one) => !before.includes(one));
  const removed = before.filter((one) => !after.includes(one));
  return [
    ...(added.length ? [{ label: t('page.proof.added', { label }), value: added.join(', ') }] : []),
    ...(removed.length
      ? [{ label: t('page.proof.removed', { label }), value: removed.join(', ') }]
      : []),
  ];
}

/** The same for values with names: a line for each that is added, changed or removed. */
export function changedValues(
  t: TFunction,
  label: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Change[] {
  const written = (value: unknown) =>
    typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  const line = (key: string) =>
    t('page.proof.change', { label: key, value: written(after[key]) || t('common.none') });
  return [
    ...Object.keys(after).flatMap((key) => {
      if (!Object.hasOwn(before, key))
        return [{ label: t('page.proof.added', { label }), value: line(key) }];
      return JSON.stringify(before[key]) === JSON.stringify(after[key])
        ? []
        : [{ label, value: line(key) }];
    }),
    ...Object.keys(before)
      .filter((key) => !Object.hasOwn(after, key))
      .map((key) => ({ label: t('page.proof.removed', { label }), value: key })),
  ];
}
