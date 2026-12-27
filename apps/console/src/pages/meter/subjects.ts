// Whom a ceiling or a rate limit is for, in words.
import { useTranslation } from 'react-i18next';

import { useNameOf } from '../../shell/useNameOf';

export const ceilingKinds = ['installation', 'group', 'user', 'key', 'user_default', 'key_default'];
export const windows = ['day', 'week', 'month'];
export const named = (kind: string) => kind === 'group' || kind === 'user' || kind === 'key';

export function useSubject(subjects: readonly string[]) {
  const { t } = useTranslation();
  const nameOf = useNameOf(subjects);
  return (kind: string, id: string) => {
    const word = t(`page.ceilings.kind.${kind}`, { defaultValue: kind });
    return id ? `${word} ${nameOf.said(id)}` : word;
  };
}
