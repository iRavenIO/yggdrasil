import { PageHeader } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

/** Stands for a page of the table until it is built. */
export default function NotBuilt({ title }: { title: string }) {
  const { t } = useTranslation();
  return <PageHeader title={title} description={t('page.notBuilt.text')} />;
}
