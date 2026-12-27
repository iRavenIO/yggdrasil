// The templates that spaces are made from. Their versions are on the page of one template.
import { Link, PageHeader, State } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { useTemplates } from '../../api/hooks/templates';
import { PageState } from '../../shell/states';

export default function Templates({ title }: { title: string }) {
  const { t } = useTranslation();
  const templates = useTemplates();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} description={t('page.templates.description')} />
      <PageState
        query={templates}
        isEmpty={(all) => all.length === 0}
        empty={{ title: t('page.templates.none'), text: t('page.templates.noneText') }}
      >
        {(all) => (
          <ul className="flex min-w-0 flex-col divide-y divide-border rounded-card border border-border bg-card">
            {all.map((one) => (
              <li key={one.id} className="flex min-w-0 flex-wrap items-center gap-3 p-4">
                <Link asChild>
                  <RouterLink to={`/templates/${encodeURIComponent(one.id)}`}>
                    {one.name}
                  </RouterLink>
                </Link>
                <span className="text-small text-text-muted">
                  {t(one.for === 'shared' ? 'page.templates.forShared' : 'page.templates.forUser')}
                </span>
                {one.is_default && <State tone="info">{t('page.templates.default')}</State>}
              </li>
            ))}
          </ul>
        )}
      </PageState>
    </div>
  );
}
