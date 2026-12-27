// What Muninn refused in a section: the field it named and why, in words.
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../../api/client';
import { detail, shown } from '../../../api/errors';

/** The reasons that the handlers of Muninn give for a section. */
export const reasons = [
  'missing',
  'not_in_the_form',
  'not_a_language',
  'not_a_text',
  'not_a_name',
  'unknown_kind',
  'out_of_range',
  'not_a_group',
  'unknown_group',
  'not_a_space',
  'not_readable',
  'not_a_folder',
  'unknown_folder',
  'unknown_file',
  'file_too_large',
  'unknown_table',
  'unknown_column',
  'unknown_input',
  'too_long',
  'too_many',
  'not_a_type',
  'not_a_row',
  'not_a_sort',
  'not_the_choices',
  'key_needed',
  'not_a_kind',
  'not_a_grouping',
  'no_default_template',
];

/** The words of a refusal that stands by itself: the field it names, and why. */
export function useRefusalWords() {
  const { t, i18n } = useTranslation();
  return (thrown: unknown) => {
    const details = thrown instanceof ApiError ? thrown.details : undefined;
    const reason = detail(details, 'reason');
    if (!reasons.includes(reason)) return shown(i18n, thrown).message;
    return `${detail(details, 'field')}: ${t(`page.safeDesign.reason.${reason}`)}`;
  };
}

/** The place of the column that a field names, or -1. */
const placeOf = (field: string) => Number(/^config\.columns\.(\d+)(?:\.|$)/.exec(field)?.[1] ?? -1);

/** `sent` are the names of the columns in the order that was sent: a place means one of them. */
export function useRefusal(error: unknown, sent: string[]) {
  const { t, i18n } = useTranslation();
  const details = error instanceof ApiError ? error.details : undefined;
  const field = detail(details, 'field');
  const reason = detail(details, 'reason');
  const words = !error
    ? ''
    : reasons.includes(reason)
      ? t(`page.safeDesign.reason.${reason}`)
      : shown(i18n, error).message;
  const refused = words ? sent[placeOf(field)] : undefined;
  /** Whether the field is this one, or a part of it that is no column. */
  const is = (name: string) =>
    field === name || (placeOf(field) < 0 && field.startsWith(`${name}.`));
  return {
    at: (name: string) => (words && is(name) ? words : undefined),
    column: (name: string) => (refused === name ? words : undefined),
    /** What none of the fields and columns that are drawn takes. */
    rest: (fields: string[], columns: string[]) =>
      fields.some(is) || (refused !== undefined && columns.includes(refused)) ? '' : words,
  };
}
