// What the console shows: the installer alone while the installation says that it is not installed,
// whatever the address, and else the console.
import { Button } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { useInstallation } from './api/hooks/install';
import { InstallUnread, ProductsContext } from './api/products';
import { App } from './App';
import type { AppProps } from './App';
import { AuthProvider } from './auth/AuthProvider';
import type { Auth } from './auth/oidc';
import { Installer } from './pages/installer/Installer';

export function Root({ auth, ...app }: AppProps & { auth: Auth }) {
  const { t } = useTranslation();
  const { data, errorUpdateCount, isFetching, refetch } = useInstallation();

  if (data?.state === 'fresh' || data?.state === 'setup') {
    return (
      <ProductsContext value={data.products}>
        <Installer auth={auth} state={data.state} />
      </ProductsContext>
    );
  }
  // A read that failed locks no session out: the console opens with everything on, the read goes on
  // behind it, and what a later answer says is off goes away without a reload.
  const unread = !data && errorUpdateCount > 0;
  if (data || unread) {
    return (
      <InstallUnread value={unread}>
        <ProductsContext value={data?.products}>
          {/* It may be a new installation, where there is nobody to sign in yet. */}
          <AuthProvider
            auth={auth}
            hold={
              unread ? (
                <main className="mx-auto flex min-h-dvh max-w-(--width-read) flex-col items-start justify-center gap-3 p-6">
                  <h1 className="font-display text-name font-bold">{t('page.waiting.title')}</h1>
                  <p role="status">{t('page.waiting.text')}</p>
                  <Button loading={isFetching} onClick={() => void refetch()}>
                    {t('common.retry')}
                  </Button>
                </main>
              ) : undefined
            }
          >
            <App {...app} />
          </AuthProvider>
        </ProductsContext>
      </InstallUnread>
    );
  }
  return <p role="status">{t('common.loading')}</p>;
}
