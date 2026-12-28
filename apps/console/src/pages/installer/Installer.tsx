// The installer.
import { Button, Skeleton } from '@iraven/odin-ui';
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { HandedOver } from '../../auth/AuthProvider';
import type { Auth } from '../../auth/oidc';
import { ProofProvider } from '../../auth/Proof';
import { useTheme } from '../../shell/theme';
import { Actions, Failure } from './common';
import { FirstOwner } from './FirstOwner';
import { Frame } from './Frame';
import { Setup } from './Setup';

export function Installer({ auth, state }: { auth: Auth; state: 'fresh' | 'setup' }) {
  const { t } = useTranslation();
  useTheme();
  useEffect(() => {
    document.title = t('page.install.title');
  }, [t]);
  return state === 'fresh' ? <FirstOwner auth={auth} /> : <AsOwner auth={auth} />;
}

/** The steps are the owner's. Anyone else is told so; nobody is sent away unasked. */
function AsOwner({ auth }: { auth: Auth }) {
  const { t } = useTranslation();
  const who = useSyncExternalStore(auth.subscribe, auth.state);
  useEffect(() => void auth.start(), [auth]);

  if (who.status === 'member' && who.member.role === 'owner') {
    return (
      <ProofProvider auth={auth}>
        <Setup onSignOut={() => void auth.signOut()} />
      </ProofProvider>
    );
  }
  if (who.status === 'handed_over') return <HandedOver />;
  if (who.status === 'loading') {
    return (
      <Frame>
        {who.error ? (
          <Failure error={who.error} onRetry={() => void auth.start()} />
        ) : (
          <Skeleton shape="lines" label={t('common.loading')} />
        )}
      </Frame>
    );
  }
  const nobody = who.status === 'signed_out';
  return (
    <Frame>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="min-w-0 font-display text-page font-bold wrap-anywhere">
          {t('page.install.unfinished')}
        </h2>
        <p className="text-body text-text-muted">
          {t(nobody ? 'page.install.ownerNeeded' : 'page.install.notOwner')}
        </p>
      </div>
      <Actions>
        <Button
          variant="primary"
          onClick={() => void (nobody ? auth.signIn('/console/') : auth.signOut())}
        >
          {t(nobody ? 'page.install.signIn' : 'page.install.signInOther')}
        </Button>
      </Actions>
    </Frame>
  );
}
