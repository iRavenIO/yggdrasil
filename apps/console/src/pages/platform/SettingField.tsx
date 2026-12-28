// One setting, drawn from the server's description of it.
import {
  Button,
  Input,
  JsonView,
  KeyValueInput,
  NumberInput,
  SecretInput,
  Select,
  Switch,
  TagInput,
} from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { api, ApiError } from '../../api/client';
import { detail, errorText } from '../../api/errors';
import { settingKeys } from '../../api/hooks/odin';
import { useMember } from '../../auth/useMember';
import { changedList, changedValues } from '../../auth/changes';
import { useProof } from '../../auth/useProof';
import { isRecord } from '../../shell/read';
import { Ask, Wrong } from '../installer/common';
import { Swatch } from '../installer/Swatch';
import { pairs, problem, texts, written } from './values';
import type { Setting } from './values';

export function useSettingName() {
  const { t, i18n } = useTranslation();
  // A setting this console has no words for is shown by its name.
  return (name: string) =>
    i18n.exists(`settings.${name}.label`) ? t(`settings.${name}.label`) : name;
}

/** The role a member needs to write this setting, or nothing when they may. */
export function useNeededRole(setting: Setting): 'admin' | 'owner' | undefined {
  const me = useMember();
  if (setting.write_role === 'owner') return me.role === 'owner' ? undefined : 'owner';
  return me.can(`odin.settings.write:${setting.name}`) ? undefined : 'admin';
}

/** A key may break after a dot or an underscore, and not inside a word. */
const breakable = (key: string) => key.replace(/[._]/g, '$&\u200b');

export function SettingField({
  setting,
  onDraft,
}: {
  setting: Setting;
  /** What is typed and not yet saved; undefined when there is nothing. */
  onDraft?: (value: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const named = useSettingName();
  const needed = useNeededRole(setting);
  const prove = useProof();
  const [draft, setDraft] = useState<unknown>(undefined);
  // A secret stays out of the state: only that something is typed is known to it.
  const secret = useRef('');
  const [typed, setTyped] = useState(false);
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiError>();

  const resource = setting.name.startsWith('odin.resource.');
  const fixed = setting.locked || needed !== undefined || resource;
  const known = ['bool', 'number', 'text', 'list', 'map', 'secret'].includes(setting.type);
  const value = draft === undefined ? setting.value : draft;
  const label = named(setting.name);
  // A setting without words is known by its key.
  const raw = label === setting.name;
  const help = i18n.exists(`settings.${setting.name}.help`)
    ? t(`settings.${setting.name}.help`)
    : undefined;
  const wrong = draft === undefined ? undefined : problem(setting, draft);
  const error = wrong ? t(`page.settings.wrong.${wrong.key}`, wrong.values ?? {}) : undefined;

  const change = (next: unknown) => {
    setDraft(next);
    setFailure(undefined);
    onDraft?.(next);
  };
  const write = async (method: 'PUT' | 'DELETE', next?: unknown) => {
    setBusy(true);
    setFailure(undefined);
    const path = `/odin/v1/settings/${encodeURIComponent(setting.name)}`;
    const words =
      method === 'DELETE'
        ? t('page.proof.reset')
        : setting.type === 'secret'
          ? t('page.proof.secret')
          : typeof next === 'boolean'
            ? t(next ? 'common.on' : 'common.off')
            : written(next);
    const now = setting.value;
    const changes =
      method === 'DELETE'
        ? []
        : Array.isArray(now) && Array.isArray(next)
          ? changedList(t, label, now.map(String), next.map(String))
          : setting.type === 'map' && isRecord(now) && isRecord(next)
            ? changedValues(t, label, now, next)
            : [];
    try {
      await prove(changes.length ? changes : [{ label, value: words }], () =>
        api<unknown>(
          method,
          path,
          method === 'PUT'
            ? { body: { value: next, if_version: setting.version } }
            : { query: { if_version: setting.version } },
        ),
      );
      await client.invalidateQueries({ queryKey: settingKeys.all });
      setDraft(undefined);
      onDraft?.(undefined);
      secret.current = '';
      setTyped(false);
      setSent((count) => count + 1);
    } catch (thrown) {
      const refused = thrown instanceof ApiError ? thrown : new ApiError(0, 'internal', '');
      setFailure(refused);
      // What is typed stays; the next save is made from the version read now.
      if (refused.code === 'version_conflict') {
        await client.invalidateQueries({ queryKey: settingKeys.all });
      }
    } finally {
      setBusy(false);
    }
  };

  // A constraint over several settings names the one that breaks it.
  const other = failure ? detail(failure.details, 'name') : '';
  const refusal =
    failure &&
    (failure.code === 'version_conflict'
      ? t('page.settings.conflict')
      : failure.code === 'setting_invalid'
        ? t('page.settings.refused', {
            name: named(other || setting.name),
            rule: detail(failure.details, 'rule'),
          })
        : errorText(i18n, failure));

  const control = () => {
    if (!known) return <JsonView value={setting.value} />;
    if (setting.type === 'bool') {
      return (
        <Switch
          label={label}
          checked={value === true}
          disabled={fixed || busy}
          onCheckedChange={(next) => void write('PUT', next)}
        />
      );
    }
    if (setting.type === 'map') {
      return (
        <KeyValueInput
          key={sent}
          label={label}
          defaultValue={pairs(value)}
          disabled={fixed}
          onValueChange={(next) =>
            change(Object.fromEntries(next.map((one) => [one.key, one.value])))
          }
          labels={{
            key: t('page.settings.key'),
            value: t('page.settings.value'),
            add: t('page.settings.add'),
            remove: t('common.remove'),
            duplicate: t('page.settings.duplicate'),
            empty: t('common.none'),
          }}
        />
      );
    }
    const allowed = setting.limits.allowed;
    return (
      <Ask label={raw ? breakable(label) : label} help={help} error={error}>
        {setting.type === 'secret' ? (
          fixed ? (
            <Input
              disabled
              value={t(setting.is_set ? 'page.settings.set' : 'page.settings.unset')}
            />
          ) : (
            <SecretInput
              key={sent}
              saved={setting.is_set}
              onValueChange={(next) => {
                secret.current = next;
                setTyped(next !== '');
                setFailure(undefined);
              }}
              labels={{
                saved: t('page.install.kept'),
                replace: t('page.settings.replace'),
                keep: t('page.settings.keep'),
              }}
            />
          )
        ) : setting.type === 'number' ? (
          <NumberInput
            key={sent}
            value={typeof value === 'number' ? value : null}
            disabled={fixed}
            onValueChange={change}
          />
        ) : setting.type === 'list' ? (
          <TagInput
            value={texts(value)}
            disabled={fixed}
            onValueChange={change}
            labels={{
              remove: t('common.remove'),
              duplicate: t('page.settings.duplicate'),
              empty: t('common.none'),
            }}
          />
        ) : allowed ? (
          <Select
            value={written(value)}
            disabled={fixed}
            onValueChange={(next) => next !== value && change(next)}
            options={allowed.map((one) => ({ value: one, label: one }))}
          />
        ) : (
          <Swatch
            colour={setting.name === 'odin.brand.color' ? written(value) : undefined}
            value={written(value)}
            disabled={fixed}
            // What cannot be changed does not look like an empty field.
            {...(fixed && {
              className: 'border-border! bg-background! text-text-muted opacity-100!',
            })}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </Ask>
    );
  };

  const changed =
    setting.type === 'secret'
      ? setting.is_set
      : JSON.stringify(setting.value) !== JSON.stringify(setting.default);
  const ready = setting.type === 'secret' ? typed : draft !== undefined && !wrong;

  const quiet = 'text-small wrap-anywhere text-text-muted';
  const saves = !fixed && known && setting.type !== 'bool' && (draft !== undefined || typed);
  return (
    <div data-keeps role="group" aria-label={label} className="flex min-w-0 flex-col gap-2">
      <div
        className={`flex min-w-0 flex-col gap-2 wrap-anywhere ${raw ? '[&_label]:font-mono [&_label]:text-code [&_label]:font-regular [&_label]:hyphens-none [&_label]:text-text-muted' : ''}`}
      >
        {!known && <p className="text-body font-semibold">{label}</p>}
        {control()}
        {(setting.type === 'bool' || setting.type === 'map' || !known) && help && (
          <p className={quiet}>{help}</p>
        )}
        {(setting.type === 'bool' || setting.type === 'map') && error && <Wrong>{error}</Wrong>}
        {!known && <p className={quiet}>{t('page.settings.unknownType')}</p>}
        {setting.locked && (
          <p className={`flex min-w-0 items-center gap-1 ${quiet}`}>
            <Lock aria-hidden className="size-3 shrink-0" />
            <span className="min-w-0">{t('page.settings.locked')}</span>
          </p>
        )}
        {needed && !setting.locked && !resource && (
          <p className={quiet}>{t('page.settings.needs', { role: t(`common.role.${needed}`) })}</p>
        )}
        {resource && (
          <p className={quiet}>
            <RouterLink to="/resources" className="text-link underline">
              {t('page.settings.resource')}
            </RouterLink>
          </p>
        )}
        {changed && setting.type !== 'secret' && (
          <p className={quiet}>
            {t('page.settings.default', { value: written(setting.default) || t('common.none') })}
          </p>
        )}
        {refusal && <Wrong>{refusal}</Wrong>}
      </div>
      {!fixed && known && (saves || changed) && (
        <div className="flex min-w-0 shrink-0 flex-wrap gap-2">
          {saves && (
            <Button
              loading={busy}
              disabled={!ready || busy}
              aria-label={t('page.settings.save', { name: label })}
              onClick={() => void write('PUT', setting.type === 'secret' ? secret.current : draft)}
            >
              {t('page.settings.saveShort')}
            </Button>
          )}
          {changed && (
            <Button
              variant="quiet"
              disabled={busy}
              aria-label={t('page.settings.reset', { name: label })}
              onClick={() => void write('DELETE')}
            >
              {t('page.settings.resetShort')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
