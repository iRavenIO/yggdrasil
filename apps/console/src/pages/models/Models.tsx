import {
  Button,
  Checkbox,
  DataTable,
  Field,
  Input,
  Link,
  PageHeader,
  PolicyEditor,
  policies,
  Select,
  State,
  Switch,
} from '@iraven/odin-ui';
import type { ColumnDef, PolicyValue } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import {
  change,
  changeModel,
  changeRoute,
  useHealth,
  create,
  remove,
  useModels,
  usePrices,
  useProviders,
  useRoutes,
} from '../../api/hooks/huginn';
import type { Model, ModelRoute, Provider } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { Empty, PageState } from '../../shell/states';
import { Delete, FormDialog, Refusal, useFieldError, useWrite, whole } from './common';
import { estimate, routeNumbers } from './choose';
import { usePolicyLabels } from './policy';
import { priceText } from './money';
import { holding, Prices } from './Prices';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useAsked } from '../../shell/useAsked';

const doors = ['openai_chat', 'openai_responses', 'anthropic_messages', 'embeddings', 'native'];

export default function Models({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const navigate = useNavigate();
  const models = useModels();
  const mayWrite = me.can('huginn.models.write');
  const [adding, setAdding] = useAsked(mayWrite);

  const add = mayWrite ? (
    <div className="flex flex-wrap items-center gap-3">
      <Link asChild>
        <RouterLink to="/providers">{t('page.models.fromProvider')}</RouterLink>
      </Link>
      <Button variant="primary" onClick={() => setAdding(true)}>
        {t('page.models.add')}
      </Button>
    </div>
  ) : undefined;

  const routes = useRoutes();
  const providers = useProviders();
  const prices = usePrices();
  const none = <span className="text-text-3">{t('common.dash')}</span>;
  /** The routes of a model that are on, in the order they are tried. */
  const routesOf = (model: Model) =>
    (routes.data ?? [])
      .filter((one) => one.model_id === model.id && one.enabled)
      .sort((a, b) => a.priority - b.priority);
  const providersOf = (model: Model) =>
    [
      ...new Set(
        routesOf(model).map(
          ({ provider_id: at }) => providers.data?.find((one) => one.id === at)?.name ?? at,
        ),
      ),
    ].join(', ');
  /** What the first route costs now, below every step of its price. */
  const priceOf = (model: Model, unit: string) => {
    const [first] = routesOf(model);
    const all = (prices.data ?? []).filter(
      (one) =>
        one.provider_id === first?.provider_id && one.upstream_model === first.upstream_model,
    );
    const state = holding(all, Date.now());
    const price = all.find(
      (one) => one.unit === unit && one.tier_from === 0 && state.get(one.id) === 'now',
    );
    if (!price) return undefined;
    // The head says "per 1M": a price for another number of tokens says its own.
    return price.per === 1_000_000
      ? priceText(price.credits)
      : t('page.prices.amount', {
          amount: priceText(price.credits),
          per: price.per.toLocaleString(i18n.language),
        });
  };

  const columns: ColumnDef<Model>[] = [
    {
      id: 'slug',
      header: t('page.models.slug'),
      cut: 'lines',
      cell: ({ row: { original: one } }) => (
        <Link asChild>
          <RouterLink className="font-semibold" to={`/models/${one.id}`}>
            {one.slug}
          </RouterLink>
        </Link>
      ),
    },
    {
      id: 'providers',
      header: t('page.models.providers'),
      cut: true,
      cell: ({ row }) => providersOf(row.original) || none,
    },
    ...(['input_token', 'output_token'] as const).map((unit) => ({
      id: unit,
      header: t(`page.models.price_${unit}`),
      align: 'end' as const,
      cell: ({ row }: { row: { original: Model } }) => priceOf(row.original, unit) ?? none,
    })),
    {
      id: 'doors',
      header: t('page.models.doors'),
      cut: 'first',
      wideOnly: 'wide',
      cell: ({ row }) =>
        row.original.doors
          .map((door) => t(`page.models.door.${door}`, { defaultValue: door }))
          .join(', '),
    },
    {
      id: 'context',
      header: t('page.models.context'),
      align: 'end',
      wideOnly: true,
      cell: ({ row }) => row.original.context_tokens.toLocaleString(i18n.language),
    },
    {
      id: 'output',
      header: t('page.models.output'),
      align: 'end',
      wideOnly: 'wide',
      cell: ({ row }) => row.original.output_tokens.toLocaleString(i18n.language),
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      cell: ({ row }) =>
        row.original.enabled ? (
          <State tone="success">{t('common.on')}</State>
        ) : (
          <span className="text-text-3">{t('common.off')}</span>
        ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!models.data?.some((one) => one.id === id) && (
        <PageHeader title={title} description={t('page.models.text')} actions={add} />
      )}
      <PageState
        query={models}
        isEmpty={(data) => data.length === 0}
        empty={{
          title: t('page.models.empty'),
          text: t('page.models.emptyText'),
        }}
        shape="table"
        what={t('page.models.notRead')}
      >
        {(rows) => {
          if (id === undefined)
            return (
              <DataTable
                columns={columns}
                rows={rows}
                rowId={(one) => one.id}
                onRowOpen={(one) => void navigate(`/models/${one.id}`)}
                empty={{ title: t('page.models.empty') }}
                labels={{ table: title, loadMore: t('common.loadMore') }}
              />
            );
          const opened = rows.find((one) => one.id === id);
          return opened ? (
            <One key={opened.id} title={title} model={opened} mayWrite={mayWrite} />
          ) : (
            <Empty text={t('page.catalogue.notHere')} />
          );
        }}
      </PageState>
      {adding && (
        <ModelForm
          onClose={() => setAdding(false)}
          onMade={(made) => void navigate(`/models/${made}`)}
        />
      )}
    </div>
  );
}

function One(props: { model: Model; mayWrite: boolean; title: string }) {
  const { model, mayWrite, title } = props;
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const routes = useRoutes();
  const providers = useProviders();
  const [editing, setEditing] = useState<Model>();
  // null: a new route.
  const [route, setRoute] = useState<ModelRoute | null>();
  const name = (provider: string) =>
    providers.data?.find((p) => p.id === provider)?.name ?? provider;

  return (
    <section aria-label={model.slug} className="flex min-w-0 flex-col gap-6">
      <ObjectHeader
        list={{ to: '/models', label: title }}
        id={model.id}
        name={model.slug}
        // What the list leaves out where there is little room.
        line={[
          ...model.doors.map((door) => t(`page.models.door.${door}`, { defaultValue: door })),
          `${t('page.models.context')}: ${model.context_tokens.toLocaleString(i18n.language)}`,
          `${t('page.models.output')}: ${model.output_tokens.toLocaleString(i18n.language)}`,
        ].join(', ')}
      />
      {mayWrite && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditing(model)}>{t('page.catalogue.edit')}</Button>
          <Button onClick={() => setRoute(null)}>{t('page.models.addRoute')}</Button>
          <Delete
            name={model.slug}
            text={t('page.models.deleteText')}
            onDelete={() => remove('models', model.id)}
            onDone={() => void navigate('/models')}
          />
        </div>
      )}
      {providers.isError && <Refusal error={providers.error} />}
      <PageState
        query={routes}
        isEmpty={(all) => !all.some((r) => r.model_id === model.id)}
        empty={{ text: t('page.models.noRoutes') }}
      >
        {(all) => {
          const mine = all.filter((r) => r.model_id === model.id);
          return (
            <>
              <ul aria-label={t('page.models.routes')} className="flex flex-col gap-2 text-body">
                {mine.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 wrap-anywhere">
                    <bdi>
                      {t('page.models.route', {
                        provider: name(r.provider_id),
                        model: r.upstream_model,
                      })}
                    </bdi>
                    <span>{t(r.enabled ? 'common.on' : 'common.off')}</span>
                    {mayWrite && (
                      <>
                        <Button
                          variant="quiet"
                          aria-label={t('page.models.editRouteOf', { name: r.upstream_model })}
                          onClick={() => setRoute(r)}
                        >
                          {t('page.catalogue.edit')}
                        </Button>
                        <Delete
                          name={r.upstream_model}
                          text={t('page.models.deleteRouteText')}
                          onDelete={() => remove('routes', r.id)}
                        />
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <Policy model={model} routes={mine} name={name} mayWrite={mayWrite} />
              {mine.map((r) => (
                <Prices key={r.id} route={r} provider={name(r.provider_id)} mayWrite={mayWrite} />
              ))}
            </>
          );
        }}
      </PageState>
      {editing && <ModelForm model={editing} onClose={() => setEditing(undefined)} />}
      {route !== undefined && (
        <RouteForm
          model={model.id}
          {...(route && { route })}
          providers={providers.data ?? []}
          onClose={() => setRoute(undefined)}
        />
      )}
    </section>
  );
}

/** The policy over the routes. The draft keeps the versions it began from. */
function Policy({
  model,
  routes,
  name,
  mayWrite,
}: {
  model: Model;
  routes: ModelRoute[];
  name: (provider: string) => string;
  mayWrite: boolean;
}) {
  const { t } = useTranslation();
  const labels = usePolicyLabels();
  const write = useWrite();
  const prices = usePrices();
  const health = useHealth();
  const [now] = useState(() => Date.now());
  const [draft, setDraft] = useState<{
    value: PolicyValue;
    model: Model;
    routes: ModelRoute[];
    /** The routes a Save has already written, while the rest is still to send. */
    saved: string[];
  }>();
  const base = draft ?? { model, routes };
  const value: PolicyValue = draft?.value ?? {
    policy: policies.find((p) => p === model.policy) ?? 'priority',
    retries: model.retries,
    candidates: routes.map((r) => ({ id: r.id, priority: r.priority, weight: r.weight })),
  };

  const save = async () => {
    const done = await write.run(async () => {
      // The routes first, each with its own version; only what changed is sent.
      for (const next of value.candidates) {
        const was = base.routes.find((r) => r.id === next.id);
        if (!was || (was.priority === next.priority && was.weight === next.weight)) continue;
        const now = await changeRoute(next.id, {
          priority: next.priority,
          weight: next.weight,
          version: was.version,
        });
        // What is written is the new base, so that another Save sends only what is left.
        setDraft(
          (d) =>
            d && {
              ...d,
              routes: d.routes.map((r) => (r.id === now.id ? now : r)),
              saved: [...d.saved.filter((id) => id !== now.id), now.id],
            },
        );
      }
      if (value.policy !== base.model.policy || value.retries !== base.model.retries) {
        const now = await changeModel(model.id, {
          policy: value.policy,
          retries: value.retries,
          version: base.model.version,
        });
        setDraft((d) => d && { ...d, model: now });
      }
    });
    if (done) setDraft(undefined);
  };

  return (
    <section aria-label={t('page.models.policy')} className="flex min-w-0 flex-col gap-2">
      <h2 className="text-lead font-semibold wrap-anywhere">{t('page.models.policy')}</h2>
      <PolicyEditor
        policy={value.policy}
        retries={value.retries ?? model.retries}
        readOnly={!mayWrite}
        labels={labels}
        candidates={value.candidates.map((c) => {
          const r = base.routes.find((one) => one.id === c.id);
          const plain = { door: model.doors?.[0] ?? '', input: 1000, output: 1000 };
          const cost = r && estimate(r, prices.data ?? [], plain, now);
          return {
            ...c,
            ...(cost !== undefined && { estCredits: cost }),
            ...routeNumbers(health.data?.find((h) => h.route === c.id)),
            label: name(r?.provider_id ?? ''),
            sublabel: r?.upstream_model ?? '',
          };
        })}
        onChange={(next) =>
          setDraft((d) => ({
            model: d?.model ?? model,
            routes: d?.routes ?? routes,
            saved: d?.saved ?? [],
            value: next,
          }))
        }
      />
      {draft && draft.saved.length > 0 && !write.working && Boolean(write.error) && (
        <p role="status" className="text-body wrap-anywhere">
          {t('page.models.savedInPart', {
            routes: draft.routes
              .filter((r) => draft.saved.includes(r.id))
              .map((r) =>
                t('page.models.route', {
                  provider: name(r.provider_id),
                  model: r.upstream_model,
                }),
              )
              .join(', '),
          })}
        </p>
      )}
      <Refusal error={write.error} />
      {draft && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" loading={write.working} onClick={() => void save()}>
            {t('page.catalogue.savePolicy')}
          </Button>
          <Button data-cancel onClick={() => setDraft(undefined)}>
            {t('page.catalogue.discard')}
          </Button>
        </div>
      )}
    </section>
  );
}

function ModelForm({
  model,
  onClose,
  onMade,
}: {
  model?: Model;
  onClose: () => void;
  onMade?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [slug, setSlug] = useState(model?.slug ?? '');
  const [chosen, setChosen] = useState(model?.doors ?? ['openai_chat']);
  const [context, setContext] = useState(String(model?.context_tokens ?? ''));
  const [output, setOutput] = useState(String(model?.output_tokens ?? ''));
  const [enabled, setEnabled] = useState(model?.enabled ?? true);
  return (
    <FormDialog
      title={t(model ? 'page.models.editTitle' : 'page.models.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={async () => {
        const body = {
          slug: slug.trim(),
          doors: chosen,
          context_tokens: whole(context) ?? 0,
          output_tokens: whole(output) ?? 0,
          enabled,
        };
        let made = '';
        const done = await write.run(async () => {
          if (model) await change('models', model.id, { ...body, version: model.version });
          else made = await create('models', body);
        });
        if (done && made) onMade?.(made);
        return done;
      }}
    >
      <Field label={t('page.models.slug')} error={at('slug')}>
        <Input value={slug} onChange={(e) => setSlug(e.target.value)} />
      </Field>
      <fieldset>
        <legend className="font-medium">{t('page.models.doors')}</legend>
        {doors.map((door) => (
          <Checkbox
            key={door}
            label={t(`page.models.door.${door}`, { defaultValue: door })}
            checked={chosen.includes(door)}
            onCheckedChange={(on) =>
              setChosen((before) =>
                on === true ? [...before, door] : before.filter((d) => d !== door),
              )
            }
          />
        ))}
        {at('doors') && <p className="text-small text-danger">{at('doors')}</p>}
      </fieldset>
      <Field label={t('page.models.context')} error={at('context_tokens')}>
        <Input inputMode="numeric" value={context} onChange={(e) => setContext(e.target.value)} />
      </Field>
      <Field label={t('page.models.output')} error={at('output_tokens')}>
        <Input inputMode="numeric" value={output} onChange={(e) => setOutput(e.target.value)} />
      </Field>
      <Switch label={t('page.catalogue.enabled')} checked={enabled} onCheckedChange={setEnabled} />
      <Refusal error={write.error} />
    </FormDialog>
  );
}

function RouteForm({
  model,
  route,
  providers,
  onClose,
}: {
  model: string;
  route?: ModelRoute;
  providers: Provider[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [provider, setProvider] = useState(route?.provider_id ?? '');
  const [upstream, setUpstream] = useState(route?.upstream_model ?? '');
  const [enabled, setEnabled] = useState(route?.enabled ?? true);
  // The version as it was when the form was opened.
  const [version] = useState(route?.version);
  return (
    <FormDialog
      title={t(route ? 'page.models.editRoute' : 'page.models.addRoute')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      blocked={!provider}
      onSubmit={() => {
        const body = { provider_id: provider, upstream_model: upstream.trim(), enabled };
        return write.run(() =>
          route
            ? change('routes', route.id, { ...body, version })
            : create('routes', { model_id: model, ...body }),
        );
      }}
    >
      <Field label={t('page.models.provider')} error={at('provider_id')}>
        <Select
          value={provider}
          onValueChange={setProvider}
          labels={{ placeholder: t('common.choose') }}
          options={providers.map((p) => ({ value: p.id, label: p.name }))}
        />
      </Field>
      <Field label={t('page.models.upstream')} error={at('upstream_model')}>
        <Input value={upstream} onChange={(e) => setUpstream(e.target.value)} />
      </Field>
      <Switch label={t('page.catalogue.enabled')} checked={enabled} onCheckedChange={setEnabled} />
      <Refusal error={write.error} />
    </FormDialog>
  );
}
