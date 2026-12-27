// The keys a person made, shown in the step that takes their role or account away.
import { Button, Checkbox } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMadeKeys } from '../../api/hooks/accounts';
import type { MadeKey } from '../../api/hooks/accounts';
import { ApiError } from '../../api/client';
import { Caution, Failure } from './common';

/** Whether a key can change who has access. */
const manages = ({ key }: MadeKey) =>
  (key.scopes ?? []).some((scope) => scope.startsWith('heimdall.'));

export function useKeyChoice(user: string, all = false) {
  const made = useMadeKeys(user);
  // Only what was touched is kept: the rest follows the list as it is now.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const keys = made.data?.keys ?? [];
  // All: whoever becomes a manager begins without the keys they made.
  const chosen = (id: string, standard: boolean) => touched[id] ?? (all || standard);
  return {
    keys,
    chosen,
    toggle: (id: string, on: boolean) => setTouched((all) => ({ ...all, [id]: on })),
    /** Nothing goes on while the list is not the current one. */
    ready: made.data !== undefined && !made.isFetching && !made.isError,
    failed: made.isError,
    loading: made.isFetching,
    reload: () => void made.refetch(),
    revoke: () =>
      keys
        .filter((one) => chosen(one.key.id ?? '', one.acts_for_users || manages(one)))
        .map((one) => one.key.id ?? ''),
    /** After a refusal that says the list or the account has moved on. */
    moved: (error: unknown) => {
      if (
        error instanceof ApiError &&
        (error.code === 'version_conflict' || error.code === 'invalid_request')
      ) {
        void made.refetch();
      }
    },
    error: made.error,
  };
}

export function KeyChoice({
  choice,
  note,
}: {
  choice: ReturnType<typeof useKeyChoice>;
  /** More words about one key, such as how much it is used. */
  note?: (id: string) => string;
}) {
  const { t } = useTranslation();
  if (choice.failed) {
    return (
      <div className="flex flex-col gap-2">
        <Caution role="alert">{t('page.revoke.blocked')}</Caution>
        <Failure error={choice.error} />
        <div>
          <Button onClick={choice.reload}>{t('common.retry')}</Button>
        </div>
      </div>
    );
  }
  if (choice.loading) return <p role="status">{t('common.loading')}</p>;
  if (choice.keys.length === 0) return <p>{t('page.revoke.none')}</p>;
  return (
    <fieldset className="flex min-w-0 flex-col text-start">
      <legend className="font-semibold">{t('page.revoke.legend')}</legend>
      <p className="mb-1 text-text-muted">{t('page.revoke.same')}</p>
      {choice.keys.map((one) => {
        const { key, acts_for_users: acts } = one;
        const standard = acts || manages(one);
        const why = acts ? (manages(one) ? 'both' : 'acts') : manages(one) ? 'manages' : 'key';
        return (
          <Checkbox
            key={key.id}
            label={[
              t(`page.revoke.${why}`, { name: key.name, hint: key.hint }),
              note?.(key.id ?? ''),
            ]
              .filter(Boolean)
              .join('. ')}
            checked={choice.chosen(key.id ?? '', standard)}
            onCheckedChange={(on) => choice.toggle(key.id ?? '', on === true)}
          />
        );
      })}
      <p className="mt-2 text-small text-text-muted">{t('page.revoke.note')}</p>
    </fieldset>
  );
}
