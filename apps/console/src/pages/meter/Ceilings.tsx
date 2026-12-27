import { locale } from '../../locale';
import { Button, DataTable, Field, Input, PageHeader, Select } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';

import {
  changeMeter,
  createMeter,
  removeMeter,
  useCeilings,
  useCeilingState,
  useLimits,
} from '../../api/hooks/huginn';
import type { Ceiling, Limit } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { Failure, OnOff } from '../access/common';
import { Delete, FormDialog, Refusal, useFieldError, useWrite, whole } from '../models/common';
import { dollars, exact } from './amounts';
import { clock, levelOf, raisedNow } from './pace';
import { UseBar } from './UseBar';
import { named, useSubject } from './subjects';

const limitKinds = ['installation', 'user', 'key', 'user_default', 'key_default'];

export default function Ceilings({ title }: { title: string }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const limits = params.get('tab') === 'limits';
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={limits ? t('nav.tab.limits') : title}
        description={t('page.ceilings.text')}
      />
      {limits ? <LimitList /> : <CeilingList />}
    </div>
  );
}

function CeilingList() {
  const { t } = useTranslation();
  const me = useMember();
  const mayWrite = me.can('huginn.ceilings.write');
  const ceilings = useCeilings();
  const state = useCeilingState(me.can('huginn.ceilings.read'));
  const subject = useSubject((ceilings.data ?? []).map((one) => one.subject_id));
  const navigate = useNavigate();
  const tooLarge = t('page.meter.tooLarge');
  const cellOf = (one: Ceiling) => state.data?.cells.find((cell) => cell.ceiling === one.id);
  const windowText = (one: Ceiling) =>
    t(`page.ceilings.window.${one.window}`, { defaultValue: one.window });
  const titleOf = (one: Ceiling) =>
    `${subject(one.subject_kind, one.subject_id)}, ${windowText(one)}`;
  // What needs attention comes first: the full ones, the near ones, then the rest, fullest first.
  const order = (rows: Ceiling[]) => {
    const rank = { full: 0, near: 1, rest: 2 };
    const part = (one: Ceiling) => {
      const cell = cellOf(one);
      return cell && one.enabled ? (cell.settled + cell.held) / cell.limit_credits : -1;
    };
    return [...rows].sort(
      (a, b) => rank[levelOf(a, cellOf(a))] - rank[levelOf(b, cellOf(b))] || part(b) - part(a),
    );
  };
  const add = mayWrite ? (
    <Button variant="primary" onClick={() => void navigate('/ceilings/new')}>
      {t('page.ceilings.add')}
    </Button>
  ) : undefined;

  const use = (one: Ceiling) => {
    if (!one.enabled) return t('page.ceilings.notCounted');
    if (one.subject_kind.endsWith('_default')) return t('page.ceilings.perSubject');
    const cell = cellOf(one);
    if (cell) return <UseBar cell={cell} warn={one.warn_percent} label={titleOf(one)} />;
    return t(state.isPending ? 'common.loading' : 'page.ceilings.unknown');
  };

  const columns: ColumnDef<Ceiling>[] = [
    {
      id: 'subject',
      header: t('page.ceilings.subject'),
      cell: ({ row: { original: one } }) => {
        const words = <bdi>{subject(one.subject_kind, one.subject_id)}</bdi>;
        return (
          <Link className="underline" to={`/ceilings/${one.id}`}>
            {words}
          </Link>
        );
      },
    },
    {
      id: 'window',
      header: t('page.ceilings.windowHead'),
      cell: ({ row }) => windowText(row.original),
    },
    {
      id: 'limit',
      header: t('page.ceilings.limit'),
      cell: ({ row: { original: one } }) => (
        <span
          title={
            exact(one.limit_credits)
              ? t('page.meter.credits', { credits: one.limit_credits })
              : undefined
          }
        >
          <bdi>
            {raisedNow(one)
              ? t('page.ceilings.raisedUntil', {
                  raised: dollars(one.raised_credits!, tooLarge),
                  until: clock(locale(), one.raised_until!),
                  limit: dollars(one.limit_credits, tooLarge),
                })
              : dollars(one.limit_credits, tooLarge)}
          </bdi>
        </span>
      ),
    },
    {
      id: 'warn',
      header: t('page.ceilings.warnHead'),
      cell: ({ row }) => (
        <bdi>{t('page.ceilings.percent', { value: row.original.warn_percent })}</bdi>
      ),
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      cell: ({ row }) => <OnOff on={row.original.enabled} />,
    },
    { id: 'use', header: t('page.ceilings.used'), cell: ({ row }) => use(row.original) },
    {
      id: 'again',
      header: t('page.ceilings.againHead'),
      cell: ({ row }) => {
        const cell = cellOf(row.original);
        return cell ? clock(locale(), cell.resets_at) : '';
      },
    },
    ...(mayWrite
      ? [
          {
            id: 'actions',
            header: t('page.ceilings.actions'),
            cell: ({ row: { original: one } }: { row: { original: Ceiling } }) => (
              <span className="flex flex-wrap gap-2">
                <Button
                  variant="quiet"
                  aria-label={t('page.ceilings.editOf', { name: titleOf(one) })}
                  onClick={() => void navigate(`/ceilings/${one.id}`)}
                >
                  {t('page.catalogue.edit')}
                </Button>
                <Delete
                  name={titleOf(one)}
                  text={t('page.ceilings.deleteText')}
                  onDelete={() => removeMeter('ceilings', one.id)}
                />
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {add && <div className="flex justify-end">{add}</div>}
      <Failure error={state.error} />
      <PageState
        query={ceilings}
        isEmpty={(data) => data.length === 0}
        empty={{ text: t('page.ceilings.empty') }}
      >
        {(rows) => (
          <DataTable
            columns={columns}
            rows={order(rows)}
            rowId={(one) => one.id}
            empty={{ title: t('page.ceilings.empty') }}
            labels={{ table: t('page.ceilings.ceilings') }}
          />
        )}
      </PageState>
    </div>
  );
}

const rates = ['rpm', 'tpm', 'concurrent'] as const;

function LimitList() {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const mayWrite = me.can('huginn.ceilings.write');
  const limits = useLimits();
  const subject = useSubject((limits.data ?? []).map((one) => one.subject_id));
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Limit>();
  const add = mayWrite ? (
    <Button variant="primary" onClick={() => setAdding(true)}>
      {t('page.ceilings.addLimit')}
    </Button>
  ) : undefined;
  const titleOf = (one: Limit) => subject(one.subject_kind, one.subject_id);

  const columns: ColumnDef<Limit>[] = [
    { id: 'subject', header: t('page.ceilings.subject'), cell: ({ row }) => titleOf(row.original) },
    ...rates.map((rate) => ({
      id: rate,
      header: t(`page.ceilings.${rate}`),
      cell: ({ row }: { row: { original: Limit } }) =>
        row.original[rate]?.toLocaleString(i18n.language) ?? t('page.ceilings.noLimit'),
    })),
    ...(mayWrite
      ? [
          {
            id: 'actions',
            header: t('page.ceilings.actions'),
            cell: ({ row: { original: one } }: { row: { original: Limit } }) => (
              <span className="flex flex-wrap gap-2">
                <Button
                  variant="quiet"
                  aria-label={t('page.ceilings.editOf', { name: titleOf(one) })}
                  onClick={() => setEditing(one)}
                >
                  {t('page.catalogue.edit')}
                </Button>
                <Delete
                  name={titleOf(one)}
                  text={t('page.ceilings.deleteLimitText')}
                  onDelete={() => removeMeter('limits', one.id)}
                />
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {add && <div className="flex justify-end">{add}</div>}
      <PageState
        query={limits}
        isEmpty={(data) => data.length === 0}
        empty={{ text: t('page.ceilings.noLimits') }}
      >
        {(rows) => (
          <DataTable
            columns={columns}
            rows={rows}
            rowId={(one) => one.id}
            empty={{ title: t('page.ceilings.noLimits') }}
            labels={{ table: t('page.ceilings.limits') }}
          />
        )}
      </PageState>
      {adding && <LimitForm onClose={() => setAdding(false)} />}
      {editing && <LimitForm limit={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function LimitForm({ limit, onClose }: { limit?: Limit; onClose: () => void }) {
  const { t } = useTranslation();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [kind, setKind] = useState('installation');
  const [subjectId, setSubjectId] = useState('');
  const [texts, setTexts] = useState({
    rpm: String(limit?.rpm ?? ''),
    tpm: String(limit?.tpm ?? ''),
    concurrent: String(limit?.concurrent ?? ''),
  });
  // Empty is no limit, sent as null.
  const number = (text: string) => (text.trim() === '' ? null : whole(text));
  const values = Object.fromEntries(rates.map((rate) => [rate, number(texts[rate])]));
  const blocked =
    Object.values(values).includes(undefined) || (!limit && named(kind) && !subjectId.trim());

  return (
    <FormDialog
      title={t(limit ? 'page.ceilings.editLimit' : 'page.ceilings.addLimit')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      blocked={blocked}
      onSubmit={() =>
        write.run(() =>
          limit
            ? changeMeter('limits', limit.id, { version: limit.version, ...values })
            : createMeter('limits', {
                subject_kind: kind,
                ...(named(kind) && { subject_id: subjectId.trim() }),
                ...values,
              }),
        )
      }
    >
      {!limit && (
        <>
          <Field label={t('page.ceilings.subject')} error={at('subject_kind')}>
            <Select
              value={kind}
              onValueChange={setKind}
              options={limitKinds.map((value) => ({
                value,
                label: t(`page.ceilings.kind.${value}`),
              }))}
            />
          </Field>
          {named(kind) && (
            <Field label={t('page.ceilings.subjectId')} error={at('subject_id')}>
              <Input value={subjectId} onChange={(event) => setSubjectId(event.target.value)} />
            </Field>
          )}
        </>
      )}
      {rates.map((rate) => (
        <Field key={rate} label={t(`page.ceilings.${rate}`)} error={at(rate)}>
          <Input
            inputMode="numeric"
            value={texts[rate]}
            onChange={(event) => setTexts({ ...texts, [rate]: event.target.value })}
          />
        </Field>
      ))}
      <Refusal error={write.error} />
    </FormDialog>
  );
}
