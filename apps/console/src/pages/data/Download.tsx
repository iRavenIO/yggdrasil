// A download of one version. The bytes come through the client of the API, because a link cannot send
// the token, and go to the browser as a file of no type that it would open.
import { Button } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { readBytes } from '../../api/hooks/muninn';
import { download } from '../meter/csv';
import { useLook } from './look';
import { fileName } from './names';
import { Refused } from './why';

/** What a page can hold without harm. The bytes pass through the memory of the tab. */
export const mostDownload = 536_870_912;

export interface DownloadProps {
  space: string;
  file: { id: string; path: string; version: number; size: number };
  label: string;
}

export function Download({ space, file, label }: DownloadProps) {
  const { t } = useTranslation();
  const look = useLook<{ name?: string }>();
  if (file.size > mostDownload) {
    return <p className="text-body text-text-muted">{t('page.data.download.tooLarge')}</p>;
  }
  return (
    <span className="flex min-w-0 flex-col items-start gap-2">
      <Button
        loading={look.busy}
        onClick={() =>
          void look.run(async (signal) => {
            const bytes = await readBytes(space, file, signal);
            // Leaving the page ends the download, also while the last bytes come.
            if (signal.aborted || bytes.size !== file.size) return {};
            const name = fileName(file.path, file.id);
            download(name, bytes);
            return { name };
          })
        }
      >
        {label}
      </Button>
      <span role="status" className="text-small text-text-muted empty:hidden">
        {look.value?.name && (
          <bdi className="wrap-anywhere">
            {t('page.data.download.given', { name: look.value.name })}
          </bdi>
        )}
      </span>
      {look.value && !look.value.name && (
        <span role="alert" className="text-small text-danger">
          {t('page.data.download.broken')}
        </span>
      )}
      <Refused error={look.error} />
    </span>
  );
}
