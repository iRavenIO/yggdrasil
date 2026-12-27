import { useTranslation } from 'react-i18next';

import type { SpaceNumbers } from '../../api/hooks/muninn';
import { Moment } from '../platform/Moment';
import { bytes } from './names';

/** How much a space holds. No name and no content of it. */
export function Numbers({ numbers }: { numbers: SpaceNumbers }) {
  const { t, i18n } = useTranslation();
  const { files, bytes: used, limit_bytes: limit, changed_at: changed } = numbers;
  const size = (n: number) => bytes(n, i18n.language);
  const over = used > limit;
  return (
    <dl className="grid min-w-0 grid-cols-[var(--width-state)_minmax(0,1fr)] content-start gap-y-1 text-body">
      <dt className="text-text-muted">{t('page.data.numbers.files')}</dt>
      <dd>
        {files === 0
          ? t('page.data.numbers.none')
          : t('page.data.numbers.count', { count: files, n: files.toLocaleString(i18n.language) })}
      </dd>
      <dt className="text-text-muted">{t('page.data.numbers.size')}</dt>
      <dd className={over ? 'text-warning' : undefined}>
        {t(over ? 'page.data.numbers.over' : 'page.data.numbers.of', {
          used: size(used),
          limit: size(limit),
        })}
      </dd>
      {changed && (
        <>
          <dt className="text-text-muted">{t('page.data.files.changed')}</dt>
          <dd>
            <Moment at={changed} />
          </dd>
        </>
      )}
    </dl>
  );
}
