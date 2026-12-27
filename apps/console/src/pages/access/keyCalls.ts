// How many calls each key made today, as the meter counted them.
import { useTranslation } from 'react-i18next';

import { useUsage } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { today, zone } from '../meter/days';

/**
 * The words about one key; they say so when the meter cannot be asked. Without Huginn there is no
 * meter and nothing is said.
 */
export function useKeyCalls() {
  const { t } = useTranslation();
  const tz = zone();
  const day = today(tz);
  const me = useMember();
  const usage = useUsage({ from: day, to: day, tz, group_by: 'key' }, me.can('huginn.usage.read'));
  if (!me.isOn('huginn')) return undefined;
  return (id: string) => {
    if (!usage.data) return t('page.takeAway.callsUnknown');
    const count = usage.data.rows
      .filter((row) => row.key === id)
      .reduce((sum, row) => sum + row.calls, 0);
    return count === 0 ? t('page.takeAway.noCall') : t('page.takeAway.calls', { count });
  };
}
