// Saved views of the list of traces. Their names and filters are the text of
// other people.
import { SavedViews } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { errorText, shown } from '../../api/errors';
import { useViews, useViewWrites } from '../../api/hooks/saga';
import type { Filter, View } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { writeFilter } from './filter';

export function Views({ filter }: { filter: Filter }) {
  const { t, i18n } = useTranslation();
  const member = useMember();
  const [params, setParams] = useSearchParams();
  const views = useViews();
  const { save, remove } = useViewWrites();
  const [opened, setOpened] = useState<{ view: View; address: string }>();
  // The note is about the filter of the view, and goes with it.
  const about = opened?.address === params.toString() ? opened.view : undefined;
  const failed = views.error ?? save.error ?? remove.error;

  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <SavedViews
        views={(views.data ?? [])
          .filter((view) => view.page === 'traces')
          .map((view) => ({ ...view, filter: view }))}
        me={member.id}
        loading={views.isPending}
        onOpen={(view) => {
          const next = writeFilter(view.filter.filter);
          setOpened({ view: view.filter, address: next.toString() });
          setParams(next);
        }}
        // What one write was refused is not told after the other.
        onSave={({ name, shared }) => {
          remove.reset();
          return save.mutateAsync({ name, shared, page: 'traces', filter });
        }}
        onDelete={(view) => {
          save.reset();
          return remove.mutateAsync(view.id);
        }}
        {...(failed && { error: errorText(i18n, shown(i18n, failed)) })}
        labels={{
          views: t('page.traces.views.title'),
          loading: t('common.loading'),
          empty: t('page.traces.views.empty'),
          shared: t('page.traces.views.shared'),
          name: t('page.traces.views.name'),
          share: t('page.traces.views.share'),
          save: t('page.traces.views.save'),
          delete: (name) => t('page.traces.views.delete', { name }),
          deleteText: (name) => t('page.traces.views.deleteText', { name }),
          confirm: {
            prompt: (name) => t('common.typeToConfirm', { name }),
            confirm: t('page.traces.views.confirm'),
            cancel: t('common.cancel'),
            close: t('common.cancel'),
          },
        }}
      />
      {(about?.q_left_out || about?.filter.q) && (
        <p role="status" className="text-body text-text-muted wrap-anywhere">
          {t(about.q_left_out ? 'page.traces.views.qLeftOut' : 'page.traces.views.qNotUsed')}
        </p>
      )}
    </div>
  );
}
