// Step 1: a key that may call and nothing else. Its text is held in this step alone, until its dialog
// closes or the page is left.
import { Button, SecretOnce } from '@iraven/odin-ui';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { keyKeys, makeKey } from '../../api/hooks/heimdall';
import { useMember } from '../../auth/useMember';
import { useProof } from '../../auth/useProof';
import { leastRole } from '../../permissions';
import { dayOf, Failure, When } from '../access/common';
import { addDays, lastSecondOf, today, zone } from '../meter/days';
import { ownPress } from './press';
import type { useOwnKey } from './queries';
import { Asking } from './Start';

const DAYS = 30;
const write = 'heimdall.keys.write';
const making = ['heimdall', 'first-key'];

export function KeyStep(props: {
  own: ReturnType<typeof useOwnKey>;
  /** Its button is the main one of the page. */
  main: boolean;
}) {
  const { own, main } = props;
  const { t, i18n } = useTranslation();
  const me = useMember();
  const client = useQueryClient();
  const prove = useProof();
  const [secret, setSecret] = useState<string | null>(null);
  const { mutate, error } = useMutation({
    mutationKey: making,
    meta: { quiet: true },
    // It returns nothing: what it returned would stay in the memory of the tab after the step is left.
    mutationFn: async () => {
      const name = t('page.start.keyName');
      const scopes = ['huginn.call'];
      const ends = lastSecondOf(addDays(today(zone()), DAYS));
      const changes = [
        { label: t('page.keys.make'), value: name },
        { label: t('page.keys.scopes'), value: scopes.join(', ') },
        { label: t('page.keys.expires'), value: dayOf(new Date(ends), i18n.language) },
      ];
      const made = await prove(changes, async () => {
        // Another tab, or a request whose answer was lost, may have made it. A repeat makes a second.
        // Asked again after a proof, which can take minutes.
        if (!(await own.none())) return;
        return makeKey({
          name,
          scopes,
          expires_at: ends,
        });
      });
      if (made) setSecret(made.secret ?? '');
    },
    onSettled: () => client.invalidateQueries({ queryKey: keyKeys }),
  });
  const working = useIsMutating({ mutationKey: making }) > 0;
  const make = () => {
    // Asked of the cache: what is drawn is too late against two presses, and forgets when it is left.
    if (client.isMutating({ mutationKey: making }) === 0) mutate();
  };

  return (
    <>
      {own.key ? (
        <p className="max-w-(--width-read) wrap-anywhere">
          <Trans
            i18nKey={own.key.expires_at ? 'page.start.keyUntil' : 'page.start.keyStands'}
            values={{ name: own.key.name }}
            components={{
              a: (
                <Link to={`/keys/${encodeURIComponent(own.key.id ?? '')}`} className="underline" />
              ),
              at: <When at={own.key.expires_at} />,
            }}
          />{' '}
          {t('page.start.keyLost')}
        </p>
      ) : !me.can(write) ? (
        <p>{t('page.start.keyNeeds', { role: t(`common.role.${leastRole([write])}`) })}</p>
      ) : !own.known ? (
        <Asking query={own} />
      ) : (
        <>
          <p className="max-w-(--width-read)">{t('page.start.keyText', { count: DAYS })}</p>
          <Failure error={error ?? own.error} />
          <Button variant={main ? 'primary' : 'secondary'} loading={working} {...ownPress(make)}>
            {t('page.keys.make')}
          </Button>
        </>
      )}
      {/* Only while a key is shown: the dialog remembers the last text it showed. */}
      {secret !== null && (
        <SecretOnce
          secret={secret}
          onClose={() => setSecret(null)}
          labels={{
            title: t('page.keys.secretTitle'),
            warning: t('page.keys.secretWarning'),
            secret: t('page.keys.secret'),
            copy: t('page.start.copyKey'),
            copied: t('page.start.keyCopied'),
            copyFailed: t('common.copyFailed'),
            done: t('page.keys.saved'),
          }}
        />
      )}
    </>
  );
}
