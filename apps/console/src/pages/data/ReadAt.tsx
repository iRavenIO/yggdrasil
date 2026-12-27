// When something was read. It stays on the page as it was then, also on the way back to it.
import { useTranslation } from 'react-i18next';

import { moment } from '../platform/Moment';

export function ReadAt({ at, pages = 1 }: { at: Date | undefined; pages?: number }) {
  const { t } = useTranslation();
  if (!at) return null;
  return (
    <p className="text-small text-text-muted">
      {t(pages > 1 ? 'page.data.readFrom' : 'page.data.readAt', { at: moment(at) })}
    </p>
  );
}
