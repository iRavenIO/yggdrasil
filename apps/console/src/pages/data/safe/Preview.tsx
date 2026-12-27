// The preview: the portal draws the section from a message, in a
// frame of the same origin. Nothing of it is read from Muninn, and nothing goes to another origin.
import { Segmented } from '@iraven/odin-ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { bodyOf, languages, sampleRows } from './draft';
import type { Draft } from './draft';

export const previewPath = '/_preview/section';
/** What the portal's page says when it listens. */
export const ready = 'odin:preview-ready';

export function Preview({ draft }: { draft: Draft }) {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<string>('en');
  const [width, setWidth] = useState('wide');
  const [theme, setTheme] = useState('light');
  const frame = useRef<HTMLIFrameElement>(null);

  const tell = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      {
        type: 'odin:preview-section',
        section: bodyOf(draft),
        rows: sampleRows(draft, language),
        language,
        theme,
      },
      window.location.origin,
    );
  }, [draft, language, theme]);

  useEffect(() => {
    tell();
    const heard = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data;
      if (typeof data === 'object' && data && 'type' in data && data.type === ready) tell();
    };
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, [tell]);

  const choice = (label: string, value: string, set: (v: string) => void, all: string[]) => (
    <Segmented
      label={label}
      value={value}
      onValueChange={set}
      options={all.map((one) => ({
        value: one,
        label: t(`page.safeDesign.look.${one}`),
      }))}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className="text-lead font-semibold">{t('page.safeDesign.preview')}</h3>
      <p className="text-small text-text-muted">{t('page.safeDesign.madeUp')}</p>
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          label={t('page.safeDesign.language')}
          value={language}
          onValueChange={setLanguage}
          options={languages.map((one) => ({ value: one, label: one.toUpperCase() }))}
        />
        {choice(t('page.safeDesign.width'), width, setWidth, ['wide', 'narrow'])}
        {choice(t('page.safeDesign.theme'), theme, setTheme, ['light', 'dark'])}
      </div>
      <iframe
        ref={frame}
        title={t('page.safeDesign.preview')}
        src={previewPath}
        onLoad={tell}
        className={`h-editor max-w-full rounded-card border border-border ${width === 'narrow' ? 'w-panel' : 'w-full'}`}
      />
    </div>
  );
}
