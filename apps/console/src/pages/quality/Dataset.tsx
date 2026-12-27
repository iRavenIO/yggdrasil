// One dataset and its items. The items are content: without the right to read content the page says
// how many there are and does not ask for them.
import {
  Button,
  DataTable,
  Dialog,
  Field,
  NumberInput,
  PageHeader,
  Textarea,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { errorLabels, shown } from '../../api/errors';
import {
  addFromTraces,
  addItems,
  exportItems,
  remove,
  removeItem,
  useDataset,
  useItems,
} from '../../api/hooks/quality';
import type { Dataset as OneDataset, DatasetItem } from '../../api/hooks/quality';
import type { Filter } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { leastRole } from '../../permissions';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { Facts, Failure, When } from '../access/common';
import { useAct } from '../access/useAct';
import { FilterSelect } from '../access/FilterSelect';
import { download } from '../meter/csv';
import { FormDialog } from '../models/common';
import { Delete, FilterFields, Refusal, TraceLink, useSave } from './common';
import { DatasetForm } from './Datasets';
import { linesOf, valueOf } from './itemText';

/** A text as it is, anything else as JSON. */
const textOf = (value: unknown) =>
  value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : JSON.stringify(value, null, 2);
/** One line of a value, for a row. */
const lineOf = (value: unknown) =>
  (typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value))
    .slice(0, 300)
    .replace(/\s+/g, ' ');

export default function Dataset({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const dataset = useDataset(id);
  const [editing, setEditing] = useState(false);
  if (dataset.error instanceof ApiError && dataset.error.status === 404) {
    return (
      <Missing
        back="/datasets"
        title={t('page.quality.datasets.missing')}
        text={t('page.quality.missingText')}
      />
    );
  }
  const may = me.can('saga.evals.write');
  const mayRead = me.can('saga.content.read');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!dataset.data && <PageHeader title={t('nav.datasets')} />}
      <PageState
        query={dataset}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.quality.datasets.oneNotRead')}
      >
        {(one) => (
          <>
            <ObjectHeader
              list={{ to: '/datasets', label: t('nav.datasets') }}
              id={one.id}
              name={one.name}
              line={[
                one.description,
                t('page.quality.datasets.line', {
                  count: one.items,
                  n: one.items.toLocaleString(i18n.language),
                  version: one.version,
                }),
              ]
                .filter(Boolean)
                .join(' ')}
              actions={
                may && (
                  <>
                    <Button onClick={() => setEditing(true)}>{t('page.catalogue.edit')}</Button>
                    <Delete
                      variant="danger"
                      name={one.name}
                      text={t('page.quality.datasets.deleteText')}
                      onDelete={() => remove('datasets', one.id)}
                      onDone={() => void navigate('/datasets')}
                    />
                  </>
                )
              }
            />
            {mayRead ? (
              <Items dataset={one} may={may} />
            ) : (
              <p role="note" className="text-text-muted">
                {t('page.quality.datasets.noRight', {
                  role: t(`common.role.${leastRole(['saga.content.read'])}`),
                })}
              </p>
            )}
            {editing && <DatasetForm stored={one} onClose={() => setEditing(false)} />}
          </>
        )}
      </PageState>
    </div>
  );
}

/** So many older versions stand in the choice; the address takes any. */
const OLDER = 50;

function Items({ dataset, may }: { dataset: OneDataset; may: boolean }) {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('version'));
  const old = Number.isInteger(asked) && asked > 0 && asked < dataset.version ? asked : undefined;
  const items = useItems(dataset.id, old ?? dataset.version, true);
  const [open, setOpen] = useState<DatasetItem | 'add' | 'traces'>();
  const [added, setAdded] = useState<number>();
  const rows = items.data?.pages.flatMap((page) => page.items) ?? [];
  // An old version is only looked at.
  const change = may && old === undefined;
  const setVersion = (value: string) =>
    setParams(value === String(dataset.version) ? {} : { version: value }, { replace: true });
  const dash = <span className="text-text-3">{t('common.dash')}</span>;
  const columns: ColumnDef<DatasetItem>[] = [
    {
      id: 'input',
      header: t('page.quality.datasets.input'),
      cut: true,
      onCard: 'title',
      cell: ({ row: { original: one } }) => (
        <button
          type="button"
          className="max-w-full cursor-pointer truncate text-start font-semibold text-link underline decoration-line-control underline-offset-3 focus-visible:outline-2 focus-visible:outline-focus"
          onClick={() => setOpen(one)}
        >
          <bdi>{lineOf(one.input)}</bdi>
        </button>
      ),
    },
    {
      id: 'expected',
      header: t('page.quality.datasets.expected'),
      cut: true,
      cell: ({ row }) => lineOf(row.original.expected) || dash,
    },
    {
      id: 'from',
      header: t('page.quality.datasets.from'),
      wideOnly: true,
      cell: ({ row }) =>
        row.original.from_trace
          ? t('page.quality.datasets.fromTrace')
          : t('page.quality.datasets.fromHand'),
    },
    {
      id: 'added',
      header: t('page.quality.datasets.added'),
      wideOnly: true,
      cell: ({ row }) => <When at={row.original.added_at} />,
    },
  ];
  const add = change ? (
    <Button variant="primary" onClick={() => setOpen('add')}>
      {t('page.quality.datasets.addItems')}
    </Button>
  ) : undefined;
  const addFirst = change && (
    <Button onClick={() => setOpen('add')}>{t('page.quality.datasets.addItems')}</Button>
  );
  const fromTraces = change && (
    <Button onClick={() => setOpen('traces')}>{t('page.quality.datasets.addTraces')}</Button>
  );
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        {dataset.version > 1 ? (
          <FilterSelect
            label={t('page.quality.datasets.version')}
            value={String(old ?? dataset.version)}
            set={old !== undefined}
            onChange={setVersion}
            options={[
              {
                value: String(dataset.version),
                label: t('page.quality.datasets.latest', { version: dataset.version }),
              },
              ...Array.from({ length: Math.min(dataset.version - 1, OLDER) }, (_, back) => {
                const version = String(dataset.version - 1 - back);
                return { value: version, label: version };
              }),
            ]}
          />
        ) : (
          <span />
        )}
        <div className="flex min-w-0 flex-wrap gap-2">
          {rows.length > 0 && <Export dataset={dataset} version={old ?? dataset.version} />}
          {fromTraces}
          {add}
        </div>
      </div>
      <p role="status" className="text-text-muted empty:hidden">
        {added !== undefined &&
          t('page.quality.datasets.addedNow', {
            count: added,
            n: added.toLocaleString(i18n.language),
          })}
      </p>
      <DataTable
        columns={columns}
        rows={rows}
        rowId={(one) => one.id}
        onRowOpen={setOpen}
        loading={items.isPending}
        {...(items.error && { error: shown(i18n, items.error) })}
        onRetry={() => void items.refetch()}
        hasMore={items.hasNextPage}
        onLoadMore={() => void items.fetchNextPage()}
        empty={{
          title: t('page.quality.datasets.noItems'),
          text: t('page.quality.datasets.noItemsText'),
          action: addFirst,
        }}
        labels={{
          table: t('page.quality.datasets.items'),
          loading: t('common.loading'),
          loadMore: t('common.loadMore'),
          error: { ...errorLabels(t), title: t('page.quality.datasets.itemsNotRead') },
        }}
      />
      {open === 'add' && (
        <AddItems id={dataset.id} onClose={() => setOpen(undefined)} onAdded={setAdded} />
      )}
      {open === 'traces' && (
        <FromTraces id={dataset.id} onClose={() => setOpen(undefined)} onAdded={setAdded} />
      )}
      {typeof open === 'object' && (
        <OneItem dataset={dataset.id} item={open} may={change} onClose={() => setOpen(undefined)} />
      )}
    </>
  );
}

const block =
  'max-h-(--width-field) min-w-0 overflow-y-auto rounded-row bg-well p-3 font-mono text-code whitespace-pre-wrap wrap-anywhere';

function OneItem({
  dataset,
  item,
  may,
  onClose,
}: {
  dataset: string;
  item: DatasetItem;
  may: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const meta = Object.keys(item.meta).length > 0 ? textOf(item.meta) : '';
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('page.quality.datasets.item')}
      labels={{ close: t('common.close') }}
    >
      <div className="flex min-w-0 flex-col gap-4">
        {(
          [
            ['input', textOf(item.input)],
            ['expected', textOf(item.expected)],
            ['meta', meta],
          ] as const
        ).map(
          ([key, text]) =>
            text && (
              <div key={key} className="flex min-w-0 flex-col gap-1">
                <h3 className="text-small text-text-muted">{t(`page.quality.datasets.${key}`)}</h3>
                {/* A long text is moved with the arrow keys, so it takes the focus. */}
                <pre
                  className={block}
                  tabIndex={0}
                  role="region"
                  aria-label={t(`page.quality.datasets.${key}`)}
                >
                  {text}
                </pre>
              </div>
            ),
        )}
        <Facts
          single
          of={[
            [t('page.quality.datasets.added'), <When key="at" at={item.added_at} />],
            ...(item.from_trace
              ? [
                  [
                    t('page.quality.datasets.from'),
                    <TraceLink key="from" id={item.from_trace} />,
                  ] satisfies [string, ReactNode],
                ]
              : []),
          ]}
        />
        {may && (
          <div className="flex justify-end">
            <Delete
              variant="danger"
              name={item.id}
              word={t('page.quality.datasets.removeItem')}
              text={t('page.quality.datasets.removeText')}
              onDelete={() => removeItem(dataset, item.id)}
              onDone={onClose}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}

const MOST = 1000;

function AddItems({
  id,
  onClose,
  onAdded,
}: {
  id: string;
  onClose: () => void;
  onAdded: (count: number) => void;
}) {
  const { t } = useTranslation();
  const save = useSave();
  const file = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [expected, setExpected] = useState('');
  const [read, setRead] = useState<{ name: string; items: object[]; wrong?: number }>();
  const tooMany = read !== undefined && read.items.length > MOST;
  const wrong = read?.wrong;
  const items =
    read?.items ??
    (input.trim()
      ? [
          {
            input: valueOf(input),
            ...(expected.trim() && { expected: valueOf(expected) }),
          },
        ]
      : []);
  return (
    <FormDialog
      title={t('page.quality.datasets.addItems')}
      action={t('page.quality.datasets.addCount', { count: Math.max(items.length, 1) })}
      onClose={onClose}
      onSubmit={() =>
        save.run(async () => {
          const answer = await addItems(id, items);
          onAdded(answer.ids.length);
        })
      }
      blocked={items.length === 0 || tooMany || wrong !== undefined}
      side
    >
      {!read && (
        <>
          <Field
            label={t('page.quality.datasets.input')}
            help={t('page.quality.datasets.inputHelp')}
          >
            <Textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} />
          </Field>
          <Field label={t('page.quality.datasets.expected')}>
            <Textarea rows={4} value={expected} onChange={(e) => setExpected(e.target.value)} />
          </Field>
        </>
      )}
      <div className="flex min-w-0 flex-col items-start gap-2">
        <input
          ref={file}
          type="file"
          accept=".jsonl,.ndjson,.txt"
          className="hidden"
          aria-label={t('page.quality.datasets.file')}
          onChange={(event) => {
            const picked = event.target.files?.[0];
            event.target.value = '';
            if (!picked) return;
            void picked.text().then((text) => setRead({ name: picked.name, ...linesOf(text) }));
          }}
        />
        <Button onClick={() => (read ? setRead(undefined) : file.current?.click())}>
          {t(read ? 'page.quality.datasets.noFile' : 'page.quality.datasets.file')}
        </Button>
        <p className="text-small text-text-muted">{t('page.quality.datasets.fileHelp')}</p>
        {read && (
          <p role="status" className={wrong || tooMany ? 'text-danger' : undefined}>
            {wrong !== undefined
              ? t('page.quality.datasets.badLine', { name: read.name, line: wrong })
              : tooMany
                ? t('page.quality.datasets.tooMany', { count: MOST })
                : t('page.quality.datasets.fileRead', {
                    name: read.name,
                    count: read.items.length,
                  })}
          </p>
        )}
      </div>
      <Refusal error={save.error} />
    </FormDialog>
  );
}

function FromTraces({
  id,
  onClose,
  onAdded,
}: {
  id: string;
  onClose: () => void;
  onAdded: (count: number) => void;
}) {
  const { t } = useTranslation();
  const save = useSave();
  const [filter, setFilter] = useState<Filter>({});
  const [days, setDays] = useState<number | null>(1);
  const [limit, setLimit] = useState<number | null>(1000);
  const within = (value: number | null, most: number) =>
    value !== null && Number.isInteger(value) && value >= 1 && value <= most;
  return (
    <FormDialog
      title={t('page.quality.datasets.addTraces')}
      action={t('page.quality.datasets.addThem')}
      onClose={onClose}
      onSubmit={() =>
        save.run(async () => {
          const from = new Date(Date.now() - (days ?? 1) * 86_400_000).toISOString();
          const answer = await addFromTraces(id, { ...filter, from }, limit ?? 1);
          onAdded(answer.added);
        })
      }
      blocked={!within(days, 366) || !within(limit, 10_000)}
      side
    >
      <p className="text-text-muted">{t('page.quality.datasets.tracesText')}</p>
      <Field
        label={t('page.quality.datasets.days')}
        error={within(days, 366) ? undefined : t('page.quality.datasets.daysWrong')}
      >
        <NumberInput value={days} min={1} max={366} onValueChange={setDays} />
      </Field>
      <Field
        label={t('page.quality.datasets.limit')}
        error={within(limit, 10_000) ? undefined : t('page.quality.datasets.limitWrong')}
      >
        <NumberInput value={limit} min={1} max={10_000} onValueChange={setLimit} />
      </Field>
      <FilterFields value={filter} onChange={setFilter} />
      <Refusal error={save.error} />
    </FormDialog>
  );
}

/** The items of the version as a file. Leaving the page ends the download. */
function Export({ dataset, version }: { dataset: OneDataset; version: number }) {
  const { t } = useTranslation();
  const { act, busy, error } = useAct();
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const save = (format: 'jsonl' | 'finetune') =>
    act(async () => {
      setSkipped(0);
      const answer = await exportItems(dataset.id, format, version);
      if (gone.current) return;
      download(`${dataset.id}-v${version}-${format}.jsonl`, answer.bytes);
      setSkipped(Number(answer.headers.get('odin-skipped')) || 0);
    }).catch(() => {});
  return (
    <>
      <Button onClick={() => setOpen(true)}>{t('page.quality.datasets.export')}</Button>
      {open && (
        <Dialog
          open
          onOpenChange={() => setOpen(false)}
          title={t('page.quality.datasets.export')}
          labels={{ close: t('common.close') }}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <p>{t('page.quality.datasets.exportText')}</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void save('jsonl')}>
                {t('page.quality.datasets.jsonl')}
              </Button>
              <Button disabled={busy} onClick={() => void save('finetune')}>
                {t('page.quality.datasets.finetune')}
              </Button>
            </div>
            <p role="status" className="empty:hidden">
              {skipped > 0 && t('page.quality.datasets.skipped', { count: skipped })}
            </p>
            <Failure error={error} />
          </div>
        </Dialog>
      )}
    </>
  );
}
