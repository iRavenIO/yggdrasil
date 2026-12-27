// The question before typed text is thrown away, for every form that stands in a page: at a "Cancel"
// or the like marked data-cancel, and at leaving the page. A dialog asks for itself, and so does a
// page with a guard of its own.
import { Button, Dialog } from '@iraven/odin-ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { forget, guarded, holdsText, watchGuards } from './held';

export function Keeper() {
  const own = useSyncExternalStore(watchGuards, guarded);
  const [waiting, setWaiting] = useState<{ area: Element; button: HTMLElement }>();
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const { target } = event;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLElement>('[data-cancel]');
      if (!button || button.closest('[role="dialog"]')) return;
      const area = button.closest('form, [data-keeps]') ?? document.querySelector('main');
      if (!area || !holdsText(area)) return;
      event.preventDefault();
      event.stopPropagation();
      setWaiting({ area, button });
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, []);
  return (
    <>
      {!own && <AtLeaving />}
      {waiting && (
        <Question
          onStay={() => setWaiting(undefined)}
          onLeave={() => {
            setWaiting(undefined);
            forget(waiting.area);
            waiting.button.click();
          }}
        />
      )}
    </>
  );
}

/** A router takes one blocker only: this one is there while no page has its own. */
function AtLeaving() {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && holdsText(),
  );
  if (blocker.state !== 'blocked') return null;
  return <Question onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />;
}

function Question({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open
      onOpenChange={onStay}
      title={t('change.leaveTitle')}
      description={t('change.leaveText')}
      labels={{ close: t('common.cancelClose') }}
      footer={
        <>
          <Button onClick={onStay}>{t('change.stay')}</Button>
          <Button variant="danger" onClick={onLeave}>
            {t('change.leave')}
          </Button>
        </>
      }
    />
  );
}
