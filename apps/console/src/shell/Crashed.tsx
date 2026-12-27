// What stands where a page broke while it was drawn, in place of the router's own page with its trace.
import { useTranslation } from 'react-i18next';

import { LoadFailed } from './states';

export function Crashed({ reload }: { reload: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="p-6">
      <LoadFailed onRetry={reload} title={t('page.crashed.title')} text={t('page.crashed.text')} />
    </main>
  );
}
