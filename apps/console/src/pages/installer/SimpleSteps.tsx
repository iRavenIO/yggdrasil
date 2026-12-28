// The steps that are not a resource.
import { Card, Checkbox, Input, Link, Radio, State } from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { startPage, useIsOn } from '../../api/products';
import { api, ApiError } from '../../api/client';
import { installationKey, useCapture, useOdinSettings } from '../../api/hooks/install';
import type { Setting } from '../../api/hooks/install';
import { useProof } from '../../auth/useProof';
import { isRecord, textOf } from '../../shell/read';
import type { Installation } from '../../api/hooks/install';
import {
  Actions,
  Ask,
  Button,
  Changed,
  detail,
  Failure,
  Loaded,
  Passed,
  Refused,
  Told,
  Trial,
  useSend,
  Wrong,
} from './common';
import { isStep, useOrder } from './steps';
import type { StepId } from './steps';
import { Swatch } from './Swatch';

type Saved = () => Promise<void>;

export function AddressStep({
  done,
  locked,
  changed,
}: {
  done: boolean;
  locked: boolean;
  changed: Saved;
}) {
  const { t } = useTranslation();
  const { busy, error, send } = useSend();
  const [took, setTook] = useState<number>();
  const works = done && !error;
  const check = (
    <Button
      variant={works ? 'secondary' : 'primary'}
      loading={busy !== undefined}
      onClick={() =>
        void send('check', async () => {
          const start = performance.now();
          await api<unknown>('POST', '/odin/v1/install/check-address');
          setTook(performance.now() - start);
          await changed();
        })
      }
    >
      {t(works ? 'page.install.testAgain' : 'page.install.test')}
    </Button>
  );
  return (
    <>
      <Ask label={t('page.install.address')}>
        <Input
          readOnly
          value={window.location.origin}
          className="border-border! bg-background! font-mono"
        />
      </Ask>
      {works &&
        (locked ? (
          <Passed ms={took} />
        ) : (
          <Trial button={check}>
            <Passed ms={took} />
          </Trial>
        ))}
      {error && <Refused error={error} />}
      <Actions main={!locked && !works}>{!locked && !works && check}</Actions>
    </>
  );
}

export function KeyServiceStep({
  done,
  locked,
  saved,
}: {
  done: boolean;
  locked: boolean;
  saved: Saved;
}) {
  const { t } = useTranslation();
  const { busy, error, last, send } = useSend();
  const [passed, setPassed] = useState<number>();
  const [ticked, setTicked] = useState(done);
  const [untickedError, setUntickedError] = useState(false);
  const save = () => {
    setUntickedError(!ticked);
    if (!ticked) return;
    void send('save', async () => {
      await api<unknown>('POST', '/odin/v1/install/steps/key_service_warning', {
        body: { done: true },
      });
      await saved();
    });
  };
  return (
    <>
      <Told tone="warning" word={t('page.install.key.read')}>
        {t('page.install.key.warning')}
      </Told>
      {!locked && (
        <div className="flex min-w-0 flex-col gap-1">
          <Checkbox
            label={t('page.install.key.tick')}
            checked={ticked}
            aria-invalid={untickedError || undefined}
            aria-describedby={untickedError ? 'untick' : undefined}
            onCheckedChange={(next) => {
              setTicked(next === true);
              setUntickedError(false);
            }}
          />
          {untickedError && <Wrong id="untick">{t('page.install.key.mustTick')}</Wrong>}
        </div>
      )}
      {!locked && (
        <Trial
          button={
            <Button
              loading={busy === 'test'}
              disabled={busy !== undefined}
              onClick={() => {
                setPassed(undefined);
                void send('test', async () => {
                  const start = performance.now();
                  await api<unknown>('POST', '/odin/v1/resources/key_service/test', { body: {} });
                  setPassed(performance.now() - start);
                });
              }}
            >
              {t(passed === undefined ? 'page.install.test' : 'page.install.testAgain')}
            </Button>
          }
        >
          {passed !== undefined && <Passed ms={passed} />}
          {error && last === 'test' && <Refused error={error} />}
        </Trial>
      )}
      {error && last !== 'test' && <Failure error={error} />}
      <Actions main={!locked}>
        {!locked && (
          <Button
            variant="primary"
            loading={busy === 'save'}
            disabled={busy !== undefined}
            onClick={save}
          >
            {t('page.install.saveOn')}
          </Button>
        )}
      </Actions>
    </>
  );
}

const put = (name: string, value: string, version: number) =>
  api<unknown>('PUT', `/odin/v1/settings/${name}`, { body: { value, if_version: version } });

export function CaptureStep({ locked, saved }: { locked: boolean; saved: Saved }) {
  const { t } = useTranslation();
  const capture = useCapture();
  const [conflict, setConflict] = useState(false);
  return (
    <>
      {conflict && <Changed />}
      <Loaded queries={[capture]}>
        {() =>
          capture.data ? (
            <CaptureForm
              key={capture.dataUpdatedAt}
              setting={capture.data}
              locked={locked || capture.data.locked}
              saved={saved}
              reload={() => {
                setConflict(true);
                void capture.refetch();
              }}
            />
          ) : (
            <>
              {!locked && (
                <p className="text-body text-text-muted">{t('page.install.capture.undeclared')}</p>
              )}
              <Actions />
            </>
          )
        }
      </Loaded>
    </>
  );
}

function CaptureForm({
  setting,
  locked,
  saved,
  reload,
}: {
  setting: Setting;
  locked: boolean;
  saved: Saved;
  reload: () => void;
}) {
  const { t } = useTranslation();
  const { busy, error, send } = useSend();
  const prove = useProof();
  // A default is no choice of the owner's.
  const [choice, setChoice] = useState(setting.is_set ? textOf(setting.value) : '');
  const [missing, setMissing] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(!choice);
    if (!choice) return;
    void send('save', async () => {
      try {
        const change = {
          label: t('page.install.capture.label'),
          value: t(`page.install.capture.${choice}`),
        };
        await prove([change], () => put(setting.name, choice, setting.version));
      } catch (thrown) {
        if (thrown instanceof ApiError && thrown.code === 'version_conflict') reload();
        throw thrown;
      }
      await saved();
    });
  };
  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 grow flex-col gap-4 *:max-w-full">
      {locked && <p className="text-small text-text-muted">{t('page.install.locked')}</p>}
      <Ask
        label={t('page.install.capture.label')}
        error={missing ? t('page.install.capture.choose') : undefined}
      >
        <Radio
          // Two lines each: the ring stands at the first.
          className="gap-3 [&_button]:mt-(--space-half) [&>div]:items-start"
          value={choice}
          disabled={locked}
          onValueChange={(next) => {
            setChoice(next);
            setMissing(false);
          }}
          options={['facts', 'content'].map((one) => ({
            value: one,
            label: t(`page.install.capture.${one}`),
          }))}
        />
      </Ask>
      {error && error.code !== 'version_conflict' && <Failure error={error} />}
      <Actions main={!locked}>
        {!locked && (
          <Button type="submit" variant="primary" loading={busy !== undefined}>
            {t('page.install.saveOn')}
          </Button>
        )}
      </Actions>
    </form>
  );
}

export const brand = ['name', 'logo_url', 'color'] as const;

export function BrandStep({ locked, saved }: { locked: boolean; saved: Saved }) {
  const settings = useOdinSettings();
  const [conflict, setConflict] = useState(false);
  return (
    <>
      {conflict && <Changed />}
      <Loaded queries={[settings]}>
        {() => (
          <BrandForm
            key={settings.dataUpdatedAt}
            settings={settings.data?.settings ?? []}
            locked={locked}
            saved={saved}
            reload={() => {
              setConflict(true);
              void settings.refetch();
            }}
          />
        )}
      </Loaded>
    </>
  );
}

function BrandForm({
  settings,
  locked,
  saved,
  reload,
}: {
  settings: Setting[];
  locked: boolean;
  saved: Saved;
  reload: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { busy, error, send } = useSend();
  const prove = useProof();
  const found = brand.map((field) => ({
    field,
    setting: settings.find((one) => one.name === `odin.brand.${field}`),
  }));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(found.map(({ field, setting }) => [field, textOf(setting?.value)])),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send('save', async () => {
      try {
        for (const { field, setting } of found) {
          const value = values[field] ?? '';
          if (!setting || setting.locked || value === textOf(setting.value)) continue;
          const change = { label: t(`page.install.brand.${field}`), value };
          await prove([change], () => put(setting.name, value, setting.version));
        }
        await api<unknown>('POST', '/odin/v1/install/steps/brand', { body: { done: true } });
      } catch (thrown) {
        if (thrown instanceof ApiError && thrown.code === 'version_conflict') reload();
        throw thrown;
      }
      await saved();
    });
  };
  const named = detail(error, 'name').replace('odin.brand.', '');
  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 grow flex-col gap-4 *:max-w-full">
      {found.map(({ field, setting }) => {
        const fixed = locked || (setting?.locked ?? false);
        return (
          <Ask
            key={field}
            label={t(`page.install.brand.${field}`)}
            help={
              fixed
                ? t('page.install.locked')
                : field === 'color'
                  ? t('page.install.brand.colorHelp')
                  : undefined
            }
            error={
              error && named === field
                ? i18n.exists(`errors.${error.code}`)
                  ? t(`errors.${error.code}`)
                  : error.message
                : undefined
            }
          >
            <Swatch
              colour={field === 'color' ? values[field] : undefined}
              value={values[field] ?? ''}
              disabled={fixed}
              onChange={(event) => setValues({ ...values, [field]: event.target.value })}
            />
          </Ask>
        );
      })}
      {error && error.code !== 'version_conflict' && <Failure error={error} />}
      <Actions main={!locked}>
        {!locked && (
          <Button type="submit" variant="primary" loading={busy !== undefined}>
            {t('page.install.saveOn')}
          </Button>
        )}
      </Actions>
    </form>
  );
}

/** Nothing to set here yet: what that means, and what comes after. */
export function ProviderStep() {
  const { t } = useTranslation();
  return (
    <>
      <Told tone="info" word={t('page.install.provider.word')}>
        {t('page.install.provider.text')}
      </Told>
      <Actions />
    </>
  );
}

export function DoneStep({
  steps,
  go,
}: {
  steps: NonNullable<Installation['steps']>;
  go: (step: StepId) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const set = useOrder().filter((id) => id !== 'done');
  const isOn = useIsOn();
  const { busy, error, send } = useSend();
  const details = isRecord(error?.details) ? error.details['missing'] : undefined;
  const missing = Array.isArray(details) ? details.filter(isStep) : [];
  return (
    <>
      <Card title={t('page.install.overview')}>
        <ul className="flex min-w-0 flex-col divide-y divide-border">
          {set.map((id) => (
            <li key={id} className="flex min-h-control min-w-0 items-center gap-3 py-1 text-body">
              <span className="min-w-0 grow wrap-anywhere">{t(`page.install.step.${id}`)}</span>
              <State tone={steps[id]?.done ? 'success' : 'info'}>
                {t(steps[id]?.done ? 'page.install.setWord' : 'page.install.leftWord')}
              </State>
              <Button
                variant="quiet"
                className="-me-3"
                aria-label={t('page.install.changeOf', { name: t(`page.install.step.${id}`) })}
                onClick={() => go(id)}
              >
                {t('page.install.change')}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      {error && <Failure error={error} />}
      {missing.length > 0 && (
        <ul aria-label={t('page.install.missing')} className="flex flex-col gap-1">
          {missing.map((step) => (
            <li key={step}>
              <Link
                href={`?step=${step}`}
                onClick={(event) => {
                  event.preventDefault();
                  go(step);
                }}
              >
                {t(`page.install.step.${step}`)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Actions main>
        <Button
          variant="primary"
          loading={busy !== undefined}
          onClick={() =>
            void send('finish', async () => {
              await api<unknown>('POST', '/odin/v1/install/finish');
              // The console opens on the page of the first call, or else on the overview.
              window.history.replaceState(null, '', `/console${startPage(isOn) ?? '/'}`);
              await client.invalidateQueries({ queryKey: installationKey });
            })
          }
        >
          {t('page.install.finish')}
        </Button>
      </Actions>
    </>
  );
}
