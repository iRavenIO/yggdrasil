import { toast } from '@iraven/odin-ui';

import { shown } from '../api/errors';
import { i18n } from '../i18n';

/** Says that a write failed, with the code and the request id. */
export function writeFailed(thrown: unknown): void {
  const error = shown(i18n, thrown);
  toast({
    title: i18n.t('common.writeFailed'),
    text: i18n.t(error.requestId ? 'common.failedText' : 'common.failedTextNoId', { ...error }),
    tone: 'danger',
    toneLabel: i18n.t('common.failure'),
  });
}
