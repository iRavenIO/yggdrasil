// How a call or a trace went: a sign and a word, the same in the list and on its own page.
import { State } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import type { Trace } from '../../api/hooks/saga';
import { refusals } from '../trace/sentence';

export type Went = 'ok' | 'second' | 'failed' | 'refused';

/** Refused: the installation did what it was told, which is not the same as a failure. */
export function wentOf(row: Pick<Trace, 'errors' | 'call'>): Went {
  if (row.call && refusals.includes(row.call.code)) return 'refused';
  if (row.errors > 0) return 'failed';
  // Every try but the last one failed, and the last one answered.
  return (row.call?.tries ?? 0) > 1 ? 'second' : 'ok';
}

const tones = { ok: 'success', second: 'warning', failed: 'danger', refused: 'danger' } as const;

export function Outcome({ went, calls = 0 }: { went: Went; calls?: number }) {
  const { t, i18n } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:flex-col max-md:items-end md:max-wide:flex-col md:max-wide:items-start">
      <span className="whitespace-nowrap">
        <State tone={tones[went]}>{t(`page.traces.${went}`)}</State>
      </span>
      {went === 'refused' && calls > 1 && (
        <span className="text-small whitespace-nowrap text-text-muted">
          {t('page.traces.standsFor', {
            count: calls,
            number: calls.toLocaleString(i18n.language),
          })}
        </span>
      )}
    </span>
  );
}
