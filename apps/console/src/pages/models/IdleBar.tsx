// The bar with the save action while nothing is changed. The bar "Not saved" takes its place with the
// first change, so the main action of a form is always at one place and always in view.
import { Button } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

/** For the page around it: the panel beside the form ends above the bar, so that all of it can be reached. */
export const besideBar =
  'wide:[&_aside]:max-h-[calc(var(--height-beside)-var(--space-8)-var(--space-4))]';

export function IdleBar({ show, isNew }: { show: boolean; isNew: boolean }) {
  const { t } = useTranslation();
  if (!show) return null;
  return (
    <div className="sticky bottom-(--space-bottom-bar) z-20 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border bg-surface-raised p-3 shadow-menu md:bottom-4">
      <p className="min-w-0 grow text-body text-text-muted">
        {t(isNew ? 'page.catalogue.nothingYet' : 'page.catalogue.nothingChanged')}
      </p>
      <span className="ms-auto">
        <Button variant="primary" disabled>
          {t('change.review')}
        </Button>
      </span>
    </div>
  );
}
