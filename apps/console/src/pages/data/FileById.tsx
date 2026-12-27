// The facts of one file by its id, also of one in the trash. It is asked for by a press only: of a
// user's space it is recorded.
import { Button, Field, Input } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { spaceRoute } from '../../api/hooks/muninn';
import type { SpaceFile } from '../../api/hooks/muninn';
import { useAct } from '../access/useAct';
import { Facts, When } from '../access/common';
import { bytes, named } from './names';
import { closes, Refused } from './why';

interface Props {
  space: string;
  /** Hears a refusal that closes the whole space, as every other read says it. */
  onLost: (error: unknown) => void;
}

export function FileById({ space, onLost }: Props) {
  const { t, i18n } = useTranslation();
  const [id, setId] = useState('');
  const [found, setFound] = useState<SpaceFile>();
  const { act, busy, error } = useAct();
  return (
    <form
      data-passing
      className="flex min-w-0 flex-col items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const file = id.trim();
        if (!file || busy) return;
        setFound(undefined);
        void act(async () => {
          try {
            setFound(await api<SpaceFile>('GET', spaceRoute(space, 'files', file, 'facts')));
          } catch (thrown) {
            if (closes(thrown)) onLost(thrown);
            throw thrown;
          }
        });
      }}
    >
      <Field label={t('page.fileById.id')} help={t('page.fileById.help')}>
        <Input value={id} onChange={(event) => setId(event.target.value)} spellCheck={false} />
      </Field>
      <Button type="submit" loading={busy}>
        {t('page.fileById.find')}
      </Button>
      <Refused error={error} of="space" />
      {found && (
        <div role="status" className="min-w-0">
          <Facts
            of={[
              [t('page.fileById.path'), <bdi key="p">{named(found.path, 1024)}</bdi>],
              [t('page.fileById.kind'), found.kind],
              [t('page.fileById.size'), bytes(found.size, i18n.language)],
              [t('page.fileById.version'), found.version],
              [t('page.fileById.changed'), <When key="c" at={found.changed_at} />],
            ]}
          />
          {found.deleted_at && (
            <p>
              {t('page.fileById.deleted')} <When at={found.deleted_at} />
            </p>
          )}
        </div>
      )}
    </form>
  );
}
