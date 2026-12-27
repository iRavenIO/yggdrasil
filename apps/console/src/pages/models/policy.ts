import type { PolicyLabels } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { priceText } from './money';
import { duration } from '../../shell/duration';

/** The words of the PolicyEditor. */
export function usePolicyLabels(): PolicyLabels {
  const { t } = useTranslation();
  const word = (key: string) => t(`page.policy.${key}`);
  return {
    policy: word('policy'),
    priority: word('priority'),
    split: word('split'),
    cheapest: word('cheapest'),
    fastest: word('fastest'),
    stable: word('stable'),
    retries: word('retries'),
    candidates: word('candidates'),
    up: (name) => t('page.policy.up', { name }),
    down: (name) => t('page.policy.down', { name }),
    weight: (name) => t('page.policy.weight', { name }),
    weightNumber: (name) => t('page.policy.weightNumber', { name }),
    cost: word('cost'),
    speed: word('speed'),
    failures: word('failures'),
    unknown: word('unknown'),
    open: word('open'),
    costValue: (credits) => t('page.policy.costValue', { cost: priceText(credits) }),
    speedValue: (ms) => duration(t, ms),
    firstByteValue: (ms) => t('page.policy.firstByte', { ms: duration(t, ms) }),
    failureValue: (percent) => t('page.ceilings.percent', { value: percent }),
    weightValue: (percent) => t('page.ceilings.percent', { value: percent }),
  };
}
