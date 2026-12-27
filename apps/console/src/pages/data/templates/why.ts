// What Muninn refused of a version: the step, and a fixed word. A word that is not known here is
// shown as it is.
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../../api/client';
import { detail, shown } from '../../../api/errors';

export const words = [
  'sql_error',
  'timeout',
  'too_large',
  'conflict',
  'internal',
  'unreadable',
  'too_many_files',
  'upgrade_running',
  'not_allowed',
  'path_invalid',
  'missing',
  'too_many',
  'replaces_rows',
  'taken',
  'ending',
  'no_statements',
  'needs_unless',
  'unless_already_true',
  'moved_in_this_version',
  'reserved',
  'same',
  'dimension',
  'distance',
  'step',
  'statement_not_allowed',
  'empty_statement',
  'more_than_one',
  'character_not_allowed',
  'rows_removed',
  'no_table_file',
  'too_many_statements',
  'file_too_large',
  'space_full',
  'draft_there',
  'not_a_draft',
  'another_waiting',
  'not_the_version_before',
  'dimension_mismatch',
  'embed_unavailable',
  'full_text_command',
  'schema_too_large',
  'sql_timeout',
  'busy',
  'store_unavailable',
];

export function useReason() {
  const { t } = useTranslation();
  return (reason: string) =>
    words.includes(reason) ? t(`page.templates.reason.${reason}`) : reason;
}

export function useRefused() {
  const { t, i18n } = useTranslation();
  const reasonOf = useReason();
  return (thrown: unknown) => {
    const error = thrown instanceof ApiError ? thrown : undefined;
    const reason =
      error?.code === 'upgrade_running' ? error.code : detail(error?.details, 'reason');
    const details = error?.details;
    const step: unknown =
      typeof details === 'object' && details !== null
        ? Object.entries(details).find(([key]) => key === 'step')?.[1]
        : undefined;
    const said = reason ? reasonOf(reason) : shown(i18n, thrown).message;
    if (typeof step !== 'number') return said;
    const statement: unknown =
      typeof details === 'object' && details !== null
        ? Object.entries(details).find(([key]) => key === 'statement')?.[1]
        : undefined;
    return typeof statement === 'number'
      ? t('page.templates.atStatement', {
          number: step + 1,
          statement: statement + 1,
          why: said,
        })
      : t('page.templates.atStep', { number: step + 1, why: said });
  };
}
