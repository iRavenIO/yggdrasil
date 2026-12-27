// The inside of every dialog with a form: the fields scroll between the head and the foot, so that the
// action is always in view, and the foot always has "Cancel" at the left of the action.
import { Button } from '@iraven/odin-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** The room that the head, the foot and the edges of a dialog leave. The edge is for the focus rings. */
export function DialogBody({
  drawer = false,
  children,
}: {
  /** Beside the page: it is as high as the window, and the foot stands at its lower edge. */
  drawer?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`-m-1 flex max-h-[calc(100dvh-4*var(--space-8))] min-w-0 flex-col gap-4 overflow-y-auto p-1 ${drawer ? 'md:h-[calc(100dvh-3*var(--space-8))] md:max-h-none' : ''}`}
    >
      {children}
    </div>
  );
}

/** "Cancel" for the foot, before the action. */
export function Cancel({ onClose, disabled = false }: { onClose: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <Button data-cancel disabled={disabled} onClick={onClose}>
      {t('common.cancel')}
    </Button>
  );
}

export function DialogFoot({
  onClose,
  disabled = false,
  children,
}: {
  onClose: () => void;
  disabled?: boolean;
  /** The action. */
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Cancel onClose={onClose} disabled={disabled} />
      {children}
    </div>
  );
}
