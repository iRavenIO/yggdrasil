import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { useHealth } from '../../api/hooks/huginn';
import type { ModelRoute } from '../../api/hooks/huginn';
import { Refusal } from './common';
import { useNumbers, useStateText } from './health-words';

/** The routes of a provider, each with its health. */
export function ProviderRoutes({ routes }: { routes: ModelRoute[] }) {
  const { t } = useTranslation();
  const health = useHealth();
  const state = useStateText();
  const numbers = useNumbers();
  return (
    <>
      {health.isError && <Refusal error={health.error} />}
      <ul className="flex min-w-0 flex-col gap-2 text-body">
        {routes.map((route) => {
          const row = health.data?.find((h) => h.route === route.id);
          const n = numbers(row);
          return (
            <li key={route.id} className="min-w-0 wrap-anywhere">
              <RouterLink className="underline" to={`/models/${route.model_id}`}>
                {route.upstream_model}
              </RouterLink>
              {row && (
                <>
                  <span className="block text-small">{state(row)}</span>
                  <span className="block text-small">{t('page.health.line', n)}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
