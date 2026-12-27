// The words of a list that shows a part of its rows.
import type { TFunction } from 'i18next';

export const partLabels = (t: TFunction) => ({
  part: (shown: number, all: number, more: boolean) =>
    t(more ? 'common.partMore' : 'common.part', { shown, all }),
  showAll: t('common.showAll'),
  showFewer: t('common.showFewer'),
});
