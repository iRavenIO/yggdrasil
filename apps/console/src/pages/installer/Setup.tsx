// The steps of the owner, one page each, in the order they are done.
import { Button } from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { installationKey, useSteps } from '../../api/hooks/install';
import type { Installation } from '../../api/hooks/install';
import { Loaded, Told, WayOn } from './common';
import { Frame, Question } from './Frame';
import { ResourceStep } from './ResourceStep';
import {
  AddressStep,
  BrandStep,
  CaptureStep,
  DoneStep,
  KeyServiceStep,
  ProviderStep,
} from './SimpleSteps';
import { isStep, useOrder } from './steps';
import type { StepId } from './steps';

const optional: StepId[] = ['mail', 'first_provider'];

export function Setup({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useTranslation();
  const query = useSteps();
  const client = useQueryClient();
  // Someone else finished.
  const installed = query.data?.state === 'installed';
  useEffect(() => {
    if (installed) void client.invalidateQueries({ queryKey: installationKey });
  }, [client, installed]);
  const signOut = (
    <Button variant="quiet" className="font-medium text-text-muted" onClick={onSignOut}>
      {t('common.signOut')}
    </Button>
  );
  if (!query.data || query.error) {
    return (
      <Frame end={signOut}>
        <Loaded queries={[query]}>{() => null}</Loaded>
      </Frame>
    );
  }
  return <Pages installation={query.data} signOut={signOut} />;
}

function Pages({ installation, signOut }: { installation: Installation; signOut: ReactNode }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const steps = installation.steps ?? {};
  const order = useOrder();
  const [current, setCurrent] = useState<StepId>(
    () => order.find((id) => !optional.includes(id) && !steps[id]?.done) ?? 'done',
  );

  const at = order.indexOf(current);
  const before = order[at - 1];
  const after = order[at + 1];
  const step = steps[current];
  const locked = step?.locked ?? false;
  const changed = () => client.invalidateQueries({ queryKey: installationKey });
  const go = (id: string) => isStep(id) && setCurrent(id);
  const saved = async () => {
    await changed();
    if (after) setCurrent(after);
  };

  return (
    <Frame current={current} steps={steps} end={signOut}>
      <Question id={current} focus />
      <WayOn.Provider
        value={{
          back: before && (() => setCurrent(before)),
          next: after && (() => setCurrent(after)),
          done: step?.done ?? false,
        }}
      >
        {locked && (
          <Told tone="info" word={t('page.install.locked')}>
            {t('page.install.lockedStep')}
          </Told>
        )}
        {current === 'base_address' && (
          <AddressStep done={step?.done ?? false} locked={locked} changed={changed} />
        )}
        {current === 'key_service' && (
          <KeyServiceStep done={step?.done ?? false} locked={locked} saved={saved} />
        )}
        {(current === 'object_store' || current === 'trace_store' || current === 'mail') && (
          <ResourceStep key={current} name={current} locked={locked} saved={saved} />
        )}
        {current === 'capture' && <CaptureStep locked={locked} saved={saved} />}
        {current === 'brand' && <BrandStep locked={locked} saved={saved} />}
        {current === 'first_provider' && <ProviderStep />}
        {current === 'done' && <DoneStep steps={steps} go={go} />}
      </WayOn.Provider>
    </Frame>
  );
}
