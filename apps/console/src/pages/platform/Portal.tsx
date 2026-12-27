import { PageHeader } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { SettingRows, Settings } from './SettingList';

export default function Portal({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.portal.text')} />
      <Settings>
        {(settings) => (
          <SettingRows settings={settings.filter((one) => one.name.startsWith('odin.portal.'))} />
        )}
      </Settings>
    </div>
  );
}
