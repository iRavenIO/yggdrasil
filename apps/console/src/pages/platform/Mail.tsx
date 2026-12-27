/// <reference types="vite/client" />
// Mail: the resource, and what each mail says.
import { Card, Field, PageHeader, Select, State } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import sample from '../../../../../mail/sample.json';
import { useResources } from '../../api/hooks/install';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { ResourceStep } from '../installer/ResourceStep';
import { fill, pieces } from './mail-preview';
import type { Piece } from './mail-preview';
import { titled } from './Moment';

const files = import.meta.glob<string>('../../../../../mail/*/*.{html,txt}', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const read = (language: string, mail: string, end: string) =>
  files[`../../../../../mail/${language}/${mail}.${end}`] ?? '';
const samples: Record<string, Record<string, string>> = sample;
const languages = ['en', 'nl', 'de'];

export default function Mail({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const resources = useResources();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.mail.text')} />
      <div className="grid min-w-0 items-start gap-5 wide:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <PageState
            query={resources}
            isEmpty={(data) => !data.resources.some((one) => one.name === 'mail')}
            empty={{ text: t('page.mail.missing') }}
          >
            {(data) => {
              const unset = data.resources.find((one) => one.name === 'mail')?.status === 'unset';
              return (
                <Card
                  className={titled}
                  title={t('page.mail.server')}
                  description={t('page.mail.testText')}
                  {...(unset && {
                    actions: <State tone="warning">{t('page.resources.status.unset')}</State>,
                  })}
                >
                  {unset && (
                    <p role="alert" className="text-body">
                      {t('page.mail.unset')}
                    </p>
                  )}
                  {!me.can('odin.resources.write') && (
                    <p className="text-small text-text-muted">
                      {t('page.settings.needs', { role: t('common.role.owner') })}
                    </p>
                  )}
                  <ResourceStep
                    name="mail"
                    locked={false}
                    saved={async () => void (await resources.refetch())}
                    mayTest={me.can('odin.settings.write')}
                    maySave={me.can('odin.resources.write')}
                  />
                </Card>
              );
            }}
          </PageState>
        </div>
        <Preview />
      </div>
    </div>
  );
}

// The mail's own look: its classes stand for the same tokens (mail/README.md).
const looks: Record<Piece['kind'], string> = {
  title: 'font-display text-dialog font-bold',
  text: 'text-text',
  quiet: 'text-text-muted',
  link: 'text-link underline',
  button: 'rounded-full bg-primary px-4 py-2 font-semibold text-primary-text',
};

function Preview() {
  const { t } = useTranslation();
  const [mail, setMail] = useState('invite_member');
  const [language, setLanguage] = useState('en');
  const values = samples[mail] ?? {};
  const [first = '', ...rest] = read(language, mail, 'txt').split('\n');
  return (
    <Card className={titled} title={t('page.mail.preview')} description={t('page.mail.plain')}>
      <div className="flex flex-wrap gap-3">
        <Field label={t('page.mail.which')}>
          <Select
            value={mail}
            onValueChange={setMail}
            options={Object.keys(samples).map((one) => ({
              value: one,
              label: t(`page.mail.name.${one}`),
            }))}
          />
        </Field>
        <Field label={t('page.mail.language')}>
          <Select
            value={language}
            onValueChange={setLanguage}
            options={languages.map((one) => ({ value: one, label: t(`page.mail.in.${one}`) }))}
          />
        </Field>
      </div>
      <p className="text-body font-semibold wrap-anywhere">
        {fill(first.replace(/^Subject: /, ''), values)}
      </p>
      <div
        role="group"
        aria-label={t('page.mail.frame')}
        className="flex min-w-0 flex-col items-start gap-3 rounded-row bg-background p-4 text-body wrap-anywhere"
      >
        {pieces(fill(read(language, mail, 'html'), values, true)).map(({ kind, text }, n) => (
          <p key={n} className={looks[kind]}>
            {text}
          </p>
        ))}
      </div>
      <h3 className="text-body font-semibold">{t('page.mail.textPart')}</h3>
      <pre className="font-mono text-code whitespace-pre-wrap wrap-anywhere">
        {fill(rest.join('\n').replace(/^\n+/, ''), values)}
      </pre>
    </Card>
  );
}
