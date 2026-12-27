// The outside systems, their state and their test.
import { Card, PageHeader, State } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { useResources } from '../../api/hooks/install';
import type { Resource } from '../../api/hooks/install';
import { useMember } from '../../auth/useMember';
import { isRecord } from '../../shell/read';
import { PageState } from '../../shell/states';
import { Actions, Button, Passed, Refused, useSend } from '../installer/common';
import { ResourceStep, shapes } from '../installer/ResourceStep';
import { moment, titled } from './Moment';

const editable = (name: string): name is keyof typeof shapes => Object.hasOwn(shapes, name);

export default function Resources({ title }: { title: string }) {
  const { t } = useTranslation();
  const resources = useResources();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.resources.text')} />
      <PageState
        query={resources}
        isEmpty={(data) => data.resources.length === 0}
        empty={{ text: t('page.resources.empty') }}
      >
        {(data) => (
          <div className="min-w-0 gap-5 *:mb-5 *:break-inside-avoid wide:columns-2">
            {data.resources.map((one) => (
              <One
                key={one.name}
                resource={one}
                reload={async () => void (await resources.refetch())}
              />
            ))}
          </div>
        )}
      </PageState>
    </div>
  );
}

const tones = { ok: 'success', unset: 'warning', failing: 'danger' } as const;

function One({ resource, reload }: { resource: Resource; reload: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const { name, status, last_test: last } = resource;
  const label = i18n.exists(`page.resources.name.${name}`)
    ? t(`page.resources.name.${name}`)
    : name;
  const cause = last && !last.ok ? (last.cause ?? '') : '';
  const mayTest = me.can('odin.settings.write');
  const maySave = me.can('odin.resources.write');
  const form = editable(name) && resource.kind === 'setting';
  const least = form ? 'owner' : 'admin';
  return (
    <Card
      className={titled}
      title={label}
      actions={<State tone={tones[status]}>{t(`page.resources.status.${status}`)}</State>}
    >
      {cause && (
        <p className="text-body wrap-anywhere text-text-muted">
          {t('page.install.lastFailed', {
            cause: i18n.exists(`page.install.cause.${cause}`)
              ? t(`page.install.cause.${cause}`)
              : cause,
          })}
        </p>
      )}
      {last && (
        <p className="text-small text-text-muted">
          {t('page.resources.tested', { at: moment(last.at) })}
        </p>
      )}
      {(form ? !maySave : !mayTest) && (
        <p className="text-small text-text-muted">
          {t('page.settings.needs', { role: t(`common.role.${least}`) })}
        </p>
      )}
      {form ? (
        <ResourceStep
          name={name}
          locked={false}
          saved={reload}
          mayTest={mayTest}
          maySave={maySave}
        />
      ) : (
        <>
          <Fields fields={resource.fields} />
          <Test name={name} may={mayTest} done={reload} />
        </>
      )}
    </Card>
  );
}

function Fields({ fields }: { fields: Record<string, unknown> }) {
  const { t, i18n } = useTranslation();
  const said = (name: string) =>
    i18n.exists(`page.resources.field.${name}`) ? t(`page.resources.field.${name}`) : name;
  return (
    <dl className="grid min-w-0 grid-cols-[var(--width-state)_minmax(0,1fr)] gap-y-1 text-body">
      {Object.entries(fields).map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-text-muted">{said(name)}</dt>
          <dd className="min-w-0 break-all">
            {isRecord(value)
              ? t(value['is_set'] === true ? 'page.settings.set' : 'page.settings.unset')
              : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Test({ name, may, done }: { name: string; may: boolean; done: () => Promise<void> }) {
  const { t } = useTranslation();
  const { busy, error, send } = useSend();
  const [passed, setPassed] = useState<number>();
  const run = () =>
    void send('test', async () => {
      setPassed(undefined);
      const start = performance.now();
      await api<unknown>('POST', `/odin/v1/resources/${encodeURIComponent(name)}/test`, {
        body: {},
      });
      setPassed(performance.now() - start);
      await done();
    });
  return (
    <>
      {passed !== undefined && <Passed ms={passed} />}
      {error && <Refused error={error} />}
      <Actions>
        <Button
          loading={busy !== undefined}
          disabled={!may || busy !== undefined}
          aria-label={t('page.resources.test', { name })}
          onClick={run}
        >
          {t('page.install.test')}
        </Button>
      </Actions>
    </>
  );
}
