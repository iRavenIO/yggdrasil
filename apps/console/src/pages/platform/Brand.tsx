// The three settings of the brand, beside a sample that wears them.
import { brandTokens, Button, Card, Field, Input, PageHeader, State } from '@iraven/odin-ui';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingRows, Settings } from './SettingList';
import { titled } from './Moment';
import { LOGO, logoAllowed } from './values';
import type { Setting } from './values';

const COLOR = 'odin.brand.color';
const NAME = 'odin.brand.name';
const HEX = /^#[0-9a-fA-F]{6}$/;

export default function Brand({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.brand.text')} />
      <Settings>{(settings) => <Form settings={settings} />}</Settings>
    </div>
  );
}

function Form({ settings }: { settings: Setting[] }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const mine = settings.filter((one) => one.name.startsWith('odin.brand.'));
  const now = (name: string) => {
    const value = drafts[name] ?? mine.find((one) => one.name === name)?.value;
    return typeof value === 'string' ? value : '';
  };
  const color = now(COLOR);
  const logo = now(LOGO);
  const theme = document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light';
  const tokens = HEX.test(color) ? brandTokens(color)[theme] : undefined;
  // The shade of thin shapes differs for most colours and is no fault of the colour.
  const adjusted = tokens !== undefined && tokens['--color-primary'] !== color.toLowerCase();
  const worn: CSSProperties = Object.fromEntries(Object.entries(tokens ?? {}));
  // Only a picture of this installation is drawn here: a typed address is not asked for.
  const drawn = logo.startsWith('/') && logoAllowed(logo);
  return (
    <div className="grid min-w-0 items-start gap-5 wide:grid-cols-2">
      <SettingRows
        settings={mine}
        onDraft={(name, value) => setDrafts((all) => ({ ...all, [name]: value }))}
      >
        {adjusted && (
          <div role="alert" className="flex min-w-0 flex-col items-start gap-2">
            <State tone="warning">{t('page.brand.contrastWord')}</State>
            <p className="max-w-(--width-read) text-body text-text-muted">
              {t('page.brand.contrast')}
            </p>
          </div>
        )}
      </SettingRows>
      <div style={worn} className="min-w-0">
        <Card
          className={titled}
          title={t('page.brand.preview')}
          description={t('page.brand.previewText')}
        >
          {drawn ? (
            <img src={logo} alt="" className="max-h-8 max-w-full self-start" />
          ) : (
            logo && <p className="text-small text-text-muted">{t('page.brand.logoLater')}</p>
          )}
          <p className="font-display text-dialog font-bold wrap-anywhere">{now(NAME)}</p>
          <p className="text-body text-link underline">{t('page.brand.sampleLink')}</p>
          <Field label={t('page.brand.sampleField')}>
            <Input />
          </Field>
          <div className="flex min-w-0 flex-wrap gap-2">
            <Button variant="primary">{t('page.brand.sampleButton')}</Button>
            <Button>{t('page.brand.sampleOther')}</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
