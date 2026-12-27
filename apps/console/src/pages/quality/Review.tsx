// The review queues: which traces people look at, how many wait, and the scores they give.
import {
  Button,
  DataTable,
  Field,
  Input,
  Link,
  MultiSelect,
  PageHeader,
  Switch,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { change, make, useConfigs, useQueues } from '../../api/hooks/quality';
import type { ReviewQueue } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { Failure, OnOff } from '../access/common';
import { FormDialog } from '../models/common';
import {
  FilterFields,
  Percent,
  percentWrong,
  Refusal,
  useFieldWords,
  useFilterWords,
  useSave,
} from './common';
import Queue from './Queue';

export default function Review({ title }: { title: string }) {
  const { queue } = useParams();
  return queue === undefined ? <Queues title={title} /> : <Queue key={queue} id={queue} />;
}

function Queues({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const queues = useQueues();
  const words = useFilterWords();
  const [open, setOpen] = useState(false);
  const add = me.can('saga.evals.write') ? (
    <Button variant="primary" onClick={() => setOpen(true)}>
      {t('page.quality.review.add')}
    </Button>
  ) : undefined;
  const addFirst = me.can('saga.evals.write') && (
    <Button onClick={() => setOpen(true)}>{t('page.quality.review.add')}</Button>
  );
  const to = (one: ReviewQueue) => `/review/${encodeURIComponent(one.id)}`;
  const count = (value: number) => value.toLocaleString(i18n.language);
  const columns: ColumnDef<ReviewQueue>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => (
        <Link asChild>
          <RouterLink className="font-semibold" to={to(row.original)}>
            <bdi>{row.original.name}</bdi>
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      onCard: 'state',
      cell: ({ row }) => <OnOff on={row.original.enabled} />,
    },
    {
      id: 'takes',
      header: t('page.quality.takes'),
      cut: true,
      wideOnly: true,
      cell: ({ row: { original: one } }) =>
        one.sample_percent === 0
          ? t('page.quality.byHand')
          : t('page.quality.share', { percent: one.sample_percent, of: words(one.filter) }),
    },
    ...(['open', 'done', 'skipped'] as const).map((key): ColumnDef<ReviewQueue> => ({
      id: key,
      header: t(`page.quality.items.${key}`),
      align: 'end',
      cell: ({ row }) => count(row.original.items[key]),
    })),
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.quality.review.text')} actions={add} />
      <PageState
        query={queues}
        isEmpty={(all) => all.length === 0}
        empty={{
          title: t('page.quality.review.empty'),
          text: t('page.quality.review.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.quality.review.notRead')}
      >
        {(all) => (
          <DataTable
            columns={columns}
            rows={all}
            rowId={(one) => one.id}
            onRowOpen={(one) => void navigate(to(one))}
            empty={{ title: t('page.quality.review.empty') }}
            labels={{ table: title }}
          />
        )}
      </PageState>
      {open && <QueueForm onClose={() => setOpen(false)} />}
    </div>
  );
}

export function QueueForm({ stored, onClose }: { stored?: ReviewQueue; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSave();
  const at = useFieldWords(save.error);
  const configs = useConfigs();
  const [name, setName] = useState(stored?.name ?? '');
  const [chosen, setChosen] = useState(stored?.configs ?? []);
  const [filter, setFilter] = useState(stored?.filter ?? {});
  const [percent, setPercent] = useState<number | null>(stored?.sample_percent ?? 10);
  const [enabled, setEnabled] = useState(stored?.enabled ?? true);
  const none = configs.data?.length === 0;
  const tooMany = chosen.length > 10;
  const body = {
    name: name.trim(),
    configs: chosen,
    filter,
    sample_percent: percent ?? 0,
    enabled,
  };
  return (
    <FormDialog
      title={t(stored ? 'page.quality.review.edit' : 'page.quality.review.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={() =>
        save.run(() =>
          stored
            ? change('review-queues', stored.id, { version: stored.version, ...body })
            : make('review-queues', body),
        )
      }
      blocked={!name.trim() || chosen.length === 0 || tooMany || percentWrong(percent)}
      side
    >
      <Field label={t('page.catalogue.name')} error={at('name')}>
        <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field
        label={t('page.quality.review.scores')}
        help={none ? t('page.quality.scores.emptyText') : t('page.quality.review.scoresHelp')}
        error={tooMany ? t('page.quality.review.tooMany') : at('configs')}
      >
        <MultiSelect
          value={chosen}
          onValueChange={setChosen}
          loading={configs.isPending}
          options={(configs.data ?? []).map((one) => ({ value: one.id, label: one.name }))}
          labels={{
            placeholder: t('common.controls.choose'),
            search: t('common.controls.search'),
            empty: t('common.controls.nothingFound'),
            options: t('common.controls.options'),
            remove: t('common.controls.remove'),
            none: t('common.controls.noneChosen'),
            count: (count) => t('common.controls.count', { count }),
          }}
        />
      </Field>
      <Failure error={configs.error} />
      <Percent value={percent} onChange={setPercent} help={t('page.quality.review.percentHelp')} />
      <FilterFields value={filter} onChange={setFilter} />
      <Switch label={t('page.catalogue.enabled')} checked={enabled} onCheckedChange={setEnabled} />
      <Refusal error={save.error} />
    </FormDialog>
  );
}
