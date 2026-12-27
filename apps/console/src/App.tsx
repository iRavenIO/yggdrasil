import { DialogWords, DocumentDirection } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { AppRoutes } from './router';
import { Crashed } from './shell/Crashed';
import { Shell } from './shell/Shell';

export interface AppProps {
  go?: (url: string) => void;
  reload?: () => void;
}

/** The console of a signed-in member. */
export function App({
  go = (url) => window.location.assign(url),
  reload = () => window.location.reload(),
}: AppProps) {
  // A data router, so that a page can ask before it is left. It is made once, and the pages
  // inside it are still those of the one table in router.tsx.
  const [router] = useState(() =>
    createBrowserRouter(
      [
        {
          path: '*',
          errorElement: <Crashed reload={reload} />,
          element: (
            <Shell go={go}>
              <AppRoutes reload={reload} />
            </Shell>
          ),
        },
      ],
      { basename: '/console' },
    ),
  );
  const { t } = useTranslation();
  return (
    <DocumentDirection>
      <DialogWords
        value={{ text: t('change.typed'), stay: t('change.stay'), leave: t('change.leave') }}
      >
        <RouterProvider router={router} />
      </DialogWords>
    </DocumentDirection>
  );
}
