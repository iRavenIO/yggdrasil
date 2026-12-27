import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import type { components } from '../../api/generated/muninn';
import { pathRoute } from '../../api/hooks/muninn';
import type { SpaceFile } from '../../api/hooks/muninn';
import { useAct } from '../access/useAct';
import { PathForm } from './PathForm';

export type Written = components['schemas']['FileWritten'];

export interface NewNoteProps {
  space: string;
  /** The folder the member is in, which the path begins with. */
  folder: string;
  onMade: (file: SpaceFile) => void;
  onCancel: () => void;
}

/** Makes an empty note. The base 0 says that nothing may be there, so none is written over. */
export function NewNote({ space, folder, onMade, onCancel }: NewNoteProps) {
  const { t } = useTranslation();
  const { act, busy, error } = useAct();
  return (
    <PathForm
      initial={folder}
      help={t('page.data.new.help')}
      action={t('page.data.new.make')}
      check={(path) => (/[^/]\.md$/.test(path) ? undefined : t('page.data.new.ending'))}
      busy={busy}
      error={error}
      onCancel={onCancel}
      onSend={(path) =>
        void act(async () => {
          const { file } = await api<Written>('PUT', pathRoute(space, path), {
            raw: { text: '', type: 'text/markdown' },
            headers: { 'odin-base': '0' },
          });
          if (file) onMade(file);
        })
      }
    />
  );
}
