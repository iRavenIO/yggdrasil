// What the pages of quality share: one write at a time, its refusal in words, a delete, a filter of
// traces and the averages of scores.
import { Button, ConfirmDialog, Field, NumberInput, Select, TagInput } from '@iraven/odin-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { ApiError } from '../../api/client';
import { detail, errorText } from '../../api/errors';
import { useRefresh } from '../../api/hooks/quality';
import type { Average, Value } from '../../api/hooks/quality';
import type { Filter } from '../../api/hooks/saga';
import { Failure } from '../access/common';
import { useAct } from '../access/useAct';

export const LINK = 'text-link underline decoration-line-control underline-offset-3 font-semibold';

/** One write at a time. The lists are read again after it, after a refusal too. */
export function useSave() {
  const refresh = useRefresh();
  const { act, busy, error } = useAct();
  const run = (work: () => Promise<unknown>): Promise<boolean> =>
    act(async () => {
      try {
        await work();
      } finally {
        void refresh();
      }
    }).then(
      () => true,
      () => false,
    );
  return { run, busy, error };
}

/** The words for a field that the server refused, to stand at that field. */
export function useFieldWords(error: unknown) {
  const { t, i18n } = useTranslation();
  return (field: string) => {
    if (!(error instanceof ApiError) || detail(error.details, 'field') !== field) return undefined;
    return detail(error.details, 'rule') === 'taken'
      ? t('page.quality.taken')
      : errorText(i18n, error);
  };
}

const users = ['review_queue', 'judge', 'experiment', 'score'];

/** Why a write was refused: a change by somebody else, what still uses it, or the server's words. */
export function Refusal({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const known = error instanceof ApiError ? error : undefined;
  const by = detail(known?.details, 'by');
  return (
    <>
      {known?.code === 'version_conflict' && (
        <p className="text-body text-danger">{t('page.catalogue.conflict')}</p>
      )}
      {known?.code === 'in_use' && users.includes(by) && (
        <p className="text-body text-danger">{t(`page.quality.inUse.${by}`)}</p>
      )}
      <Failure error={error} />
    </>
  );
}

/** A delete that asks for the name. A refusal is said in the dialog, which stays. */
export function Delete({
  name,
  text,
  word,
  variant = 'quiet',
  onDelete,
  onDone,
}: {
  name: string;
  text: string;
  /** The word on the button, where it is not "Delete". */
  word?: string;
  variant?: 'quiet' | 'danger';
  onDelete: () => Promise<unknown>;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { run, error } = useSave();
  const says = word ?? t('page.catalogue.delete');
  const title = word
    ? t('page.quality.removeOf', { name })
    : t('page.catalogue.deleteOf', { name });
  return (
    <>
      <Button
        variant={variant}
        aria-label={word ? `${word}: ${name}` : title}
        onClick={() => setOpen(true)}
      >
        {says}
      </Button>
      {open && (
        <ConfirmDialog
          open
          onOpenChange={setOpen}
          title={title}
          description={
            <>
              {text}
              <Refusal error={error} />
            </>
          }
          name={name}
          onConfirm={async () => {
            if (!(await run(onDelete))) throw new Error('refused');
            onDone?.();
          }}
          labels={{
            prompt: (typed) => t('common.typeToConfirm', { name: typed }),
            confirm: says,
            cancel: t('common.cancel'),
            close: t('common.cancelClose'),
            working: t('common.loading'),
          }}
        />
      )}
    </>
  );
}

/** A value of a score in words. */
export function useValue() {
  const { t, i18n } = useTranslation();
  return (value: Value) =>
    typeof value === 'boolean'
      ? t(value ? 'page.rules.yes' : 'page.rules.no')
      : typeof value === 'number'
        ? value.toLocaleString(i18n.language, { maximumFractionDigits: 3 })
        : value;
}

export function Averages({ of }: { of: Average[] }) {
  const { t, i18n } = useTranslation();
  const say = useValue();
  if (of.length === 0) return <p className="text-text-muted">{t('page.quality.noScores')}</p>;
  return (
    <dl className="flex min-w-0 flex-col gap-1">
      {of.map((one) => (
        <div key={one.name} className="flex min-w-0 flex-wrap justify-between gap-x-3">
          <dt className="min-w-0 text-text-muted wrap-anywhere">
            <bdi>{one.name}</bdi>
          </dt>
          <dd className="tabular-nums">
            {t('page.quality.average', {
              value: say(one.average),
              count: one.count,
              n: one.count.toLocaleString(i18n.language),
            })}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const ANY = '-';
const statuses = ['ok', 'error', 'refused', 'failed'] as const;

/**
 * Which traces: what a queue, a judge or a dataset takes. Only the parts that this form shows are
 * changed; the others of a filter made elsewhere stay as they are.
 */
export function FilterFields({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (next: Filter) => void;
}) {
  const { t } = useTranslation();
  const set = <K extends keyof Filter>(key: K, next: Filter[K] | undefined) => {
    const rest = { ...value };
    delete rest[key];
    onChange(next === undefined ? rest : { ...rest, [key]: next });
  };
  return (
    <>
      {(['name', 'model'] as const).map((key) => (
        <Field
          key={key}
          label={t(`page.quality.filter.${key}`)}
          help={t('page.quality.filter.help')}
        >
          <TagInput
            value={value[key] ?? []}
            onValueChange={(next) => set(key, next.length > 0 ? next : undefined)}
            labels={{
              remove: t('common.controls.remove'),
              duplicate: t('common.controls.duplicate'),
              empty: t('page.quality.filter.all'),
            }}
          />
        </Field>
      ))}
      <Field label={t('page.quality.filter.status')}>
        <Select
          value={value.status ?? ANY}
          onValueChange={(next) =>
            set(
              'status',
              statuses.find((one) => one === next),
            )
          }
          options={[
            { value: ANY, label: t('page.quality.filter.any') },
            ...statuses.map((one) => ({ value: one, label: t(`page.quality.status.${one}`) })),
          ]}
        />
      </Field>
    </>
  );
}

/** What a filter lets in, in one line. */
export function useFilterWords() {
  const { t } = useTranslation();
  return (filter: Filter) => {
    const { name, model, status, ...rest } = filter;
    const said = [
      ...(name?.length ? [name.join(', ')] : []),
      ...(model?.length ? [model.join(', ')] : []),
      ...(status ? [t(`page.quality.status.${status}`)] : []),
      ...(Object.keys(rest).length > 0 ? [t('page.quality.filter.more')] : []),
    ];
    return said.join('; ') || t('page.quality.filter.everything');
  };
}

export function Percent({
  value,
  onChange,
  help,
}: {
  value: number | null;
  onChange: (next: number | null) => void;
  help: string;
}) {
  const { t } = useTranslation();
  const wrong = percentWrong(value);
  return (
    <Field
      label={t('page.quality.percent')}
      help={help}
      error={wrong ? t('page.quality.percentWrong') : undefined}
    >
      <NumberInput value={value} min={0} max={100} onValueChange={onChange} />
    </Field>
  );
}
export const percentWrong = (value: number | null) =>
  value === null || !Number.isInteger(value) || value < 0 || value > 100;

export function TraceLink({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <RouterLink className={LINK} to={`/traces/${encodeURIComponent(id)}`}>
      <bdi className="wrap-anywhere">{children ?? id}</bdi>
    </RouterLink>
  );
}
