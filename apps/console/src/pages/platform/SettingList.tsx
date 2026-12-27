// The settings that a page shows, read once and drawn one by one.
import { InCard, useFrame } from '@iraven/odin-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useSettings } from '../../api/hooks/odin';
import { Empty, PageState } from '../../shell/states';
import { SettingField } from './SettingField';
import type { Setting } from './values';

export function Settings({ children }: { children: (settings: Setting[]) => ReactNode }) {
  const { t } = useTranslation();
  const settings = useSettings();
  return (
    <PageState
      query={settings}
      isEmpty={(data) => data.settings.length === 0}
      empty={{ text: t('page.settings.empty') }}
    >
      {(data) => children(data.settings)}
    </PageState>
  );
}

/** Settings in one card, with a line between them. */
export function SettingRows({
  settings,
  onDraft,
  action,
  title,
  children,
}: {
  settings: Setting[];
  title?: string;
  /** What stands under the last one. */
  children?: ReactNode;
  onDraft?: (name: string, value: unknown) => void;
  /** What to do when there is none. */
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const frame = useFrame();
  if (settings.length === 0) return <Empty text={t('page.settings.empty')} action={action} />;
  return (
    <div
      className={`flex max-w-(--width-read) min-w-0 flex-col divide-y divide-border px-4 *:py-4 ${frame}`}
    >
      {title && <h2 className="text-lead font-semibold wrap-anywhere">{title}</h2>}
      <InCard value={true}>
        {settings.map((one) => (
          <SettingField
            key={one.name}
            setting={one}
            {...(onDraft && { onDraft: (value) => onDraft(one.name, value) })}
          />
        ))}
        {children}
      </InCard>
    </div>
  );
}
