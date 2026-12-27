import {
  Button,
  Checkbox,
  DataTable,
  EffectPanel,
  Field,
  Input,
  PageHeader,
  PolicyEditor,
  policies,
  Select,
  Switch,
} from '@iraven/odin-ui';
import type { ColumnDef, PolicyValue } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import {
  change,
  create,
  remove,
  useHealth,
  useModels,
  useNames,
  usePrices,
  useProviders,
  useRoutes,
  useRefresh,
} from '../../api/hooks/huginn';
import type { Model, Name } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { Changes, useDraft } from '../../shell/editing';
import { TodayUse } from '../../shell/TodayUse';
import { Empty, PageState } from '../../shell/states';
import { OnOff } from '../access/common';
import { Delete, FormDialog, Refusal, useFieldError, useWrite, whole } from './common';
import { bestRoute, routeNumbers } from './choose';
import { WouldHappen } from './WouldHappen';
import { usePolicyLabels } from './policy';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useNameOf } from '../../shell/useNameOf';
import { useAsked } from '../../shell/useAsked';

export default function Names({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const navigate = useNavigate();
  const names = useNames();
  const models = useModels();
  const mayWrite = me.can('huginn.names.write');
  const [adding, setAdding] = useAsked(mayWrite);
  const add = mayWrite ? (
    <Button variant="primary" onClick={() => setAdding(true)}>
      {t('page.names.add')}
    </Button>
  ) : undefined;
  const nameOf = useNameOf(
    (names.data ?? []).flatMap((one) => (one.visible_to === 'all' ? [] : one.visible_to)),
  );
  const seen = (one: Name) =>
    one.visible_to === 'all' ? t('page.names.all') : one.visible_to.map(nameOf.said).join(', ');

  const columns: ColumnDef<Name>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cell: ({ row: { original: one } }) => (
        <RouterLink className="underline" to={`/names/${one.id}`}>
          {one.name}
        </RouterLink>
      ),
    },
    {
      id: 'policy',
      header: t('page.policy.policy'),
      cell: ({ row }) => t(`page.policy.${row.original.policy}`),
    },
    { id: 'seen', header: t('page.names.visible'), cell: ({ row }) => seen(row.original) },
    {
      id: 'cache',
      header: t('page.names.cache'),
      cell: ({ row }) => t(row.original.cache_enabled ? 'common.on' : 'common.off'),
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      cell: ({ row }) => <OnOff on={row.original.enabled} />,
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {!names.data?.some((one) => one.id === id) && (
        <PageHeader title={title} description={t('page.names.text')} actions={add} />
      )}
      <PageState
        query={names}
        isEmpty={(data) => data.length === 0}
        empty={{ text: t('page.names.empty'), action: add }}
      >
        {(rows) => {
          if (id === undefined)
            return (
              <DataTable
                columns={columns}
                rows={rows}
                rowId={(one) => one.id}
                onRowOpen={(one) => void navigate(`/names/${one.id}`)}
                empty={{ title: t('page.names.empty') }}
                labels={{ table: title, loadMore: t('common.loadMore') }}
              />
            );
          const opened = rows.find((one) => one.id === id);
          return opened ? (
            <One
              key={opened.id}
              title={title}
              name={opened}
              models={models.data ?? []}
              mayWrite={mayWrite}
            />
          ) : (
            <Empty text={t('page.catalogue.notHere')} />
          );
        }}
      </PageState>
      {models.isError && <Refusal error={models.error} />}
      {adding && (
        <Form
          models={models.data ?? []}
          onClose={() => setAdding(false)}
          onMade={(made) => void navigate(`/names/${made}`)}
        />
      )}
    </div>
  );
}

function One(props: { name: Name; models: Model[]; mayWrite: boolean; title: string }) {
  const { name, models, mayWrite, title } = props;
  const nameOf = useNameOf(name.visible_to === 'all' ? [] : name.visible_to);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const labels = usePolicyLabels();
  const [editing, setEditing] = useState<Name>();
  const routes = useRoutes();
  const providers = useProviders();
  const prices = usePrices();
  const [now] = useState(() => Date.now());
  const health = useHealth();
  const catalogue = {
    models,
    routes: routes.data ?? [],
    providers: providers.data ?? [],
    prices: prices.data ?? [],
    health: health.data ?? [],
  };
  /** A model has the value of the route it would try first. */
  const known = (id: string) => {
    const model = models.find((m) => m.id === id);
    const best = model && bestRoute(model, catalogue, now);
    if (!best) return {};
    return { estCredits: best.cost, ...routeNumbers(best.health) };
  };
  const refresh = useRefresh();
  const stored: PolicyValue = {
    policy: policies.find((p) => p === name.policy) ?? 'priority',
    candidates: name.models.map((m) => ({ id: m.model, priority: m.priority, weight: m.weight })),
  };
  // The draft keeps the version it began from.
  const draft = useDraft({ version: name.version, value: stored });
  const { value } = draft;
  const [error, setError] = useState<unknown>();
  const slug = (id: string) => models.find((m) => m.id === id)?.slug ?? id;
  const ordered = (one: PolicyValue) =>
    [...one.candidates].sort((a, b) => a.priority - b.priority).map((c) => slug(c.id));
  const asName = (one: PolicyValue): Name => ({
    ...name,
    policy: one.policy,
    models: one.candidates.map((c) => ({ model: c.id, priority: c.priority, weight: c.weight })),
  });

  return (
    <section aria-label={name.name} className="flex min-w-0 flex-col gap-6">
      <ObjectHeader
        list={{ to: '/names', label: title }}
        id={name.id}
        name={name.name}
        line={<OnOff on={name.enabled} />}
      />
      <EffectPanel
        title={t('change.effect')}
        effect={
          <>
            {routes.data && providers.data && prices.data && (
              <WouldHappen
                name={name}
                {...(draft.dirty && { after: asName(value) })}
                catalogue={catalogue}
                healthFailed={health.isError}
                healthPending={health.isPending}
              />
            )}
            <TodayUse names={[name.name]} />
          </>
        }
      >
        <div className="flex min-w-0 flex-col gap-3">
          <p className="max-w-(--width-read) text-body">
            {t('page.names.summary', {
              seen:
                name.visible_to === 'all'
                  ? t('page.names.all')
                  : name.visible_to.map(nameOf.said).join(', '),
              cache: name.cache_enabled
                ? t('page.names.cacheOn', {
                    seconds: name.cache_ttl_seconds,
                    scope: t(`page.names.scope_${name.cache_scope}`),
                  })
                : t('common.off'),
            })}
          </p>
          {mayWrite && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setEditing(name)}>{t('page.catalogue.edit')}</Button>
              <Delete
                name={name.name}
                text={t('page.names.deleteText')}
                onDelete={() => remove('names', name.id)}
                onDone={() => void navigate('/names')}
              />
            </div>
          )}
        </div>
        {value.candidates.length === 0 ? (
          <Empty text={t('page.names.noModels')} />
        ) : (
          <PolicyEditor
            key={draft.key}
            policy={value.policy}
            readOnly={!mayWrite}
            labels={labels}
            candidates={value.candidates.map((c) => ({
              ...c,
              ...known(c.id),
              label: slug(c.id),
            }))}
            onChange={(next) => draft.set(next)}
          />
        )}
        <Refusal error={error} />
      </EffectPanel>
      <Changes
        draft={draft}
        objectId={name.id}
        refresh={refresh}
        onError={setError}
        describe={(one) => [
          { id: 'policy', label: t('page.policy.policy'), text: labels[one.policy] ?? one.policy },
          { id: 'order', label: t('page.names.orderLine'), text: ordered(one).join(', ') },
          ...(one.policy === 'split'
            ? [
                {
                  id: 'weights',
                  label: t('page.names.weights'),
                  text: one.candidates.map((c) => `${slug(c.id)} ${c.weight}`).join(', '),
                },
              ]
            : []),
        ]}
        action={(before, after) => {
          if (before.policy !== after.policy)
            return t('page.names.choose', { policy: labels[after.policy] ?? after.policy });
          const [first] = ordered(after);
          if (ordered(before)[0] !== first) return t('page.names.first', { name: first });
          if (ordered(before).join() !== ordered(after).join()) return t('page.names.saveOrder');
          return t('page.names.saveWeights');
        }}
        write={async (one, version) =>
          await change('names', name.id, {
            policy: one.policy,
            models: asName(one).models,
            version,
          })
        }
      />
      {editing && <Form name={editing} models={models} onClose={() => setEditing(undefined)} />}
    </section>
  );
}

function Form({
  name,
  models,
  onClose,
  onMade,
}: {
  name?: Name;
  models: Model[];
  onClose: () => void;
  onMade?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [text, setText] = useState(name?.name ?? '');
  const [chosen, setChosen] = useState(name?.models.map((m) => m.model) ?? []);
  const [all, setAll] = useState(name ? name.visible_to === 'all' : true);
  const [seen, setSeen] = useState(
    name && name.visible_to !== 'all' ? name.visible_to.join(', ') : '',
  );
  const [cache, setCache] = useState(name?.cache_enabled ?? false);
  const [ttl, setTtl] = useState(String(name?.cache_ttl_seconds ?? 3600));
  const [scope, setScope] = useState(name?.cache_scope ?? 'user');
  const [enabled, setEnabled] = useState(name?.enabled ?? true);
  const toggle = (id: string, on: boolean) =>
    setChosen((before) => (on ? [...before, id] : before.filter((x) => x !== id)));

  return (
    <FormDialog
      title={t(name ? 'page.names.editTitle' : 'page.names.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={async () => {
        const body = {
          name: text.trim(),
          // A model that stays keeps its place and weight; a new one goes last.
          models: chosen.map(
            (model, index) =>
              name?.models.find((m) => m.model === model) ?? {
                model,
                priority: 100 + index,
                weight: 100,
              },
          ),
          visible_to: all ? 'all' : seen.split(/[\s,]+/).filter(Boolean),
          cache_enabled: cache,
          cache_ttl_seconds: whole(ttl) ?? 0,
          cache_scope: scope,
          enabled,
        };
        let made = '';
        const done = await write.run(async () => {
          if (name) await change('names', name.id, { ...body, version: name.version });
          else made = await create('names', body);
        });
        if (done && made) onMade?.(made);
        return done;
      }}
    >
      <Field label={t('page.catalogue.name')} help={t('page.names.nameHelp')} error={at('name')}>
        <Input value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <fieldset>
        <legend className="font-medium">{t('page.names.models')}</legend>
        {models.map((m) => (
          <Checkbox
            key={m.id}
            label={m.slug}
            checked={chosen.includes(m.id)}
            onCheckedChange={(on) => toggle(m.id, on === true)}
          />
        ))}
        {at('models') && <p className="text-small text-danger">{at('models')}</p>}
      </fieldset>
      <Switch label={t('page.names.all')} checked={all} onCheckedChange={setAll} />
      {!all && (
        <Field
          label={t('page.names.groups')}
          help={t('page.names.groupsHelp')}
          error={at('visible_to')}
        >
          <Input value={seen} onChange={(e) => setSeen(e.target.value)} />
        </Field>
      )}
      <Switch label={t('page.names.cache')} checked={cache} onCheckedChange={setCache} />
      {cache && (
        <>
          <Field label={t('page.names.ttl')} error={at('cache_ttl_seconds')}>
            <Input inputMode="numeric" value={ttl} onChange={(e) => setTtl(e.target.value)} />
          </Field>
          <Field label={t('page.names.scope')} error={at('cache_scope')}>
            <Select
              value={scope}
              onValueChange={setScope}
              options={['user', 'shared'].map((value) => ({
                value,
                label: t(`page.names.scope_${value}`),
              }))}
            />
          </Field>
        </>
      )}
      <Switch label={t('page.catalogue.enabled')} checked={enabled} onCheckedChange={setEnabled} />
      <Refusal error={write.error} />
    </FormDialog>
  );
}
