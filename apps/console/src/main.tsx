import { QueryClientProvider } from '@tanstack/react-query';
import '@iraven/odin-ui/tokens.css';
import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';

import { createQueryClient } from './api/query';
import { createAuth } from './auth/oidc';
import { i18n } from './i18n';
import { chosen, show } from './language';
import { Frame, isShared } from './pages/shared-trace/Frame';
import { Root } from './Root';
import './words-of-parts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no root element.');

// A link to one trace is read by a person without an account: this page has no session, no menu and
// none of the console around it.
const Shared = lazy(() => import('./pages/shared-trace/SharedTrace'));

function console_() {
  const auth = createAuth();
  return (
    <QueryClientProvider client={createQueryClient()}>
      <Root auth={auth} />
    </QueryClientProvider>
  );
}

const start = () =>
  createRoot(root).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        {isShared(window.location.pathname) ? (
          <Frame>
            <Shared />
          </Frame>
        ) : (
          console_()
        )}
      </I18nextProvider>
    </StrictMode>,
  );

// The words first, so that no page shows twice. Without them the console is in English.
void show(chosen()).then(start, start);
