import {
  Button,
  Checkbox,
  DataTable,
  Dialog,
  Field,
  Input,
  MoneyInput,
  PageHeader,
  SecretInput,
  Select,
  Switch,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import {
  addKnown,
  change,
  create,
  remove,
  useDrivers,
  useProviders,
  useRoutes,
} from '../../api/hooks/huginn';
import type { Driver, Provider } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { Empty, PageState } from '../../shell/states';
import { OnOff } from '../access/common';
import { Delete, FormDialog, Refusal, useFieldError, useWrite, whole } from './common';
import { priceText } from './money';
import { ProviderRoutes } from './ProviderRoutes';
import { ProviderTest } from './ProviderTest';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useAsked } from '../../shell/useAsked';

const NONE = 'none';
const windows = ['day', 'week', 'month'];
const unencrypted = (address: string) => /^\s*http:/i.test(address);

export default function Providers({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const navigate = useNavigate();
  const providers = useProviders();
  const drivers = useDrivers();
  // The provider just made, while its next steps are open.
  const [made, setMade] = useState<string>();
  const fresh = providers.data?.find((one) => one.id === made);
  const mayWrite = me.can('huginn.providers.write');
  const [adding, setAdding] = useAsked(mayWrite);

  const add = mayWrite ? (
    <Button variant="primary" onClick={() => setAdding(true)}>
      {t('page.providers.add')}
    </Button>
  ) : undefined;

  const columns: ColumnDef<Provider>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cell: ({ row: { original: one } }) => (
        <RouterLink className="underline" to={`/providers/${one.id}`}>
          {one.name}
        </RouterLink>
      ),
    },
    { id: 'driver', header: t('page.providers.driver'), cell: ({ row }) => row.original.driver },
    {
      id: 'address',
      header: t('page.providers.address'),
      cell: ({ row: { original: one } }) => <Address value={one.base_url} />,
    },
    {
      id: 'state',
      header: t('page.catalogue.state'),
      cell: ({ row }) => <OnOff on={row.original.enabled} />,
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {!providers.data?.some((one) => one.id === id) && (
        <PageHeader title={title} description={t('page.providers.text')} actions={add} />
      )}
      <PageState
        query={providers}
        isEmpty={(data) => data.length === 0}
        empty={{ text: t('page.providers.empty'), action: add }}
      >
        {(rows) => {
          if (id === undefined)
            return (
              <DataTable
                columns={columns}
                rows={rows}
                rowId={(one) => one.id}
                onRowOpen={(one) => void navigate(`/providers/${one.id}`)}
                empty={{ title: t('page.providers.empty') }}
                labels={{ table: title, loadMore: t('common.loadMore') }}
              />
            );
          const opened = rows.find((one) => one.id === id);
          return opened ? (
            <One
              key={opened.id}
              title={title}
              provider={opened}
              driver={drivers.data?.find((d) => d.name === opened.driver)}
              drivers={drivers.data ?? []}
              mayWrite={mayWrite}
            />
          ) : (
            <Empty text={t('page.catalogue.notHere')} />
          );
        }}
      </PageState>
      {drivers.isError && <Refusal error={drivers.error} />}
      {adding && (
        <Form
          drivers={drivers.data ?? []}
          onClose={() => setAdding(false)}
          onMade={(made) => {
            setMade(made);
            void navigate(`/providers/${made}`);
          }}
        />
      )}
      {fresh && (
        <NextSteps
          provider={fresh}
          driver={drivers.data?.find((d) => d.name === fresh.driver)}
          onClose={() => setMade(undefined)}
        />
      )}
    </div>
  );
}

/** The rest of adding a provider: test it, then tick the models it should serve. */
function NextSteps({
  provider,
  driver,
  onClose,
}: {
  provider: Provider;
  driver: Driver | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const me = useMember();
  const routes = useRoutes();
  const mine = routes.data?.filter((route) => route.provider_id === provider.id) ?? [];
  const taken = mine.map((r) => r.upstream_model);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('page.providers.next', { name: provider.name })}
      labels={{ close: t('common.cancelClose') }}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className="text-body">{t('page.providers.nextText')}</p>
        <ProviderTest
          id={provider.id}
          routed={taken}
          known={(driver?.models ?? []).map((m) => m.upstream_model)}
        />
        {me.can('huginn.models.write') && driver && (
          <Known provider={provider} driver={driver} taken={taken} />
        )}
        <span>
          <Button onClick={onClose}>{t('page.providers.done')}</Button>
        </span>
      </div>
    </Dialog>
  );
}

function Address({ value }: { value: string }) {
  const { t } = useTranslation();
  return (
    <span className="wrap-anywhere">
      {value}
      {unencrypted(value) && (
        <strong className="block text-small text-danger">{t('page.providers.unencrypted')}</strong>
      )}
    </span>
  );
}

function One({
  provider,
  driver,
  drivers,
  mayWrite,
  title,
}: {
  title: string;
  provider: Provider;
  driver: Driver | undefined;
  drivers: Driver[];
  mayWrite: boolean;
}) {
  const { t } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const routes = useRoutes();
  // The provider as it was when the form was opened: its version goes with the change.
  const [editing, setEditing] = useState<Provider>();
  const mine = routes.data?.filter((route) => route.provider_id === provider.id);
  const limit = (value: number | null) => value ?? t('common.none');

  return (
    <section aria-label={provider.name} className="flex min-w-0 flex-col gap-6">
      <ObjectHeader
        list={{ to: '/providers', label: title }}
        id={provider.id}
        name={provider.name}
        line={provider.driver}
      />
      <dl className="grid min-w-0 gap-1 text-body">
        <dt className="font-medium">{t('page.providers.driver')}</dt>
        <dd>{provider.driver}</dd>
        <dt className="font-medium">{t('page.providers.address')}</dt>
        <dd>
          <Address value={provider.base_url} />
        </dd>
        <dt className="font-medium">{t('page.providers.secret')}</dt>
        <dd>{t(provider.has_secret ? 'page.providers.secretSet' : 'page.providers.secretNone')}</dd>
        <dt className="font-medium">{t('page.providers.rpm')}</dt>
        <dd>{limit(provider.rpm)}</dd>
        <dt className="font-medium">{t('page.providers.tpm')}</dt>
        <dd>{limit(provider.tpm)}</dd>
        <dt className="font-medium">{t('page.providers.budget')}</dt>
        <dd title={`${provider.budget_credits ?? ''}`}>
          {provider.budget_credits === null ? (
            t('common.none')
          ) : (
            <bdi>
              {t(`page.providers.per_${provider.budget_window ?? 'month'}`, {
                amount: priceText(provider.budget_credits),
              })}
            </bdi>
          )}
        </dd>
      </dl>
      {mayWrite && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditing(provider)}>{t('page.catalogue.edit')}</Button>
          <Delete
            name={provider.name}
            text={t('page.providers.deleteText')}
            onDelete={() => remove('providers', provider.id)}
            onDone={() => void navigate('/providers')}
          />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="text-lead font-semibold wrap-anywhere">{t('page.providers.routes')}</h2>
        {routes.isError && <Refusal error={routes.error} />}
        {mine?.length === 0 && <p>{t('page.providers.noRoutes')}</p>}
        {mine && mine.length > 0 && <ProviderRoutes routes={mine} />}
      </div>
      {mine &&
        (mayWrite ? (
          <ProviderTest
            id={provider.id}
            routed={mine.map((r) => r.upstream_model)}
            known={(driver?.models ?? []).map((m) => m.upstream_model)}
          />
        ) : (
          <p className="text-body">{t('page.providers.testNotYours')}</p>
        ))}
      {me.can('huginn.models.write') && driver && mine && (
        <Known provider={provider} driver={driver} taken={mine.map((r) => r.upstream_model)} />
      )}
      {editing && (
        <Form provider={editing} drivers={drivers} onClose={() => setEditing(undefined)} />
      )}
    </section>
  );
}

/** The models the driver knows: one write makes the model, its route and its list prices. */
function Known({
  provider,
  driver,
  taken,
}: {
  provider: Provider;
  driver: Driver;
  taken: string[];
}) {
  const { t } = useTranslation();
  const write = useWrite();
  const [chosen, setChosen] = useState<string[]>([]);
  const offered = (driver.models ?? []).filter((m) => !taken.includes(m.upstream_model));
  if (offered.length === 0) return null;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="font-medium">{t('page.providers.known')}</legend>
      <p className="text-body">{t('page.providers.proposedText')}</p>
      {offered.map((m) => (
        <div key={m.upstream_model} className="min-w-0">
          <Checkbox
            label={m.upstream_model}
            checked={chosen.includes(m.upstream_model)}
            onCheckedChange={(on) =>
              setChosen((before) =>
                on === true
                  ? [...before, m.upstream_model]
                  : before.filter((x) => x !== m.upstream_model),
              )
            }
          />
          <ul className="ps-6 text-small text-text-muted">
            {Object.entries(m.prices ?? {}).flatMap(([unit, tiers]) =>
              tiers.map((price) => (
                <li key={`${unit} ${price.tier_from}`}>
                  <bdi>
                    {t('page.providers.proposed', {
                      unit: t(`page.prices.unit_${unit}`),
                      amount: priceText(price.credits),
                      per: price.per,
                      from: price.tier_from,
                    })}
                  </bdi>
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
      <Refusal error={write.error} />
      <div>
        <Button
          variant="primary"
          disabled={chosen.length === 0}
          loading={write.working}
          onClick={() =>
            void write
              .run(() => addKnown(provider.id, chosen))
              .then((done) => done && setChosen([]))
          }
        >
          {t('page.providers.addKnown')}
        </Button>
      </div>
    </fieldset>
  );
}

function Form({
  provider,
  drivers,
  onClose,
  onMade,
}: {
  provider?: Provider;
  drivers: Driver[];
  onClose: () => void;
  onMade?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [kind, setKind] = useState(provider?.driver ?? '');
  const [name, setName] = useState(provider?.name ?? '');
  const [address, setAddress] = useState(provider?.base_url ?? '');
  const [options, setOptions] = useState<Record<string, string>>(provider?.options ?? {});
  const [rpm, setRpm] = useState(String(provider?.rpm ?? ''));
  const [tpm, setTpm] = useState(String(provider?.tpm ?? ''));
  const [budget, setBudget] = useState<number | null>(provider?.budget_credits ?? null);
  const [badBudget, setBadBudget] = useState(false);
  const [per, setPer] = useState(provider?.budget_window ?? NONE);
  const [enabled, setEnabled] = useState(provider?.enabled ?? true);
  // The secret is held outside the state, leaves it when it is sent, and is not kept after.
  const secret = useRef('');
  const [typed, setTyped] = useState(false);
  const [field, setField] = useState(0);

  const driver = drivers.find((d) => d.name === kind);
  const fixed = driver?.base_url.fixed ?? '';
  // Any change of the address, its path included, needs the secret again: the service says so.
  const moved = provider !== undefined && !fixed && address.trim() !== provider.base_url;
  const needsSecret = provider === undefined || moved;
  const count = (text: string) => (text.trim() === '' ? null : (whole(text) ?? -1));

  const submit = async () => {
    const value = secret.current;
    secret.current = '';
    setTyped(false);
    // The field is made anew, so the page holds the secret no longer.
    setField((n) => n + 1);
    const body = {
      name: name.trim(),
      ...(fixed ? {} : { base_url: address.trim() }),
      ...(value ? { secret: value } : {}),
      options: Object.fromEntries(Object.entries(options).filter(([, v]) => v !== '')),
      rpm: count(rpm),
      tpm: count(tpm),
      budget_credits: per === NONE ? null : budget,
      budget_window: per === NONE ? null : per,
      enabled,
    };
    let made = '';
    const done = await write.run(async () => {
      if (provider) {
        await change('providers', provider.id, { ...body, version: provider.version });
      } else made = await create('providers', { driver: kind, ...body });
    });
    if (done && made) onMade?.(made);
    return done;
  };

  return (
    <FormDialog
      title={t(provider ? 'page.providers.editTitle' : 'page.providers.add')}
      action={t('page.catalogue.save')}
      onClose={onClose}
      onSubmit={submit}
      blocked={!driver || (needsSecret && !typed) || badBudget || (per !== NONE && budget === null)}
    >
      {!provider && (
        <Field label={t('page.providers.driver')} error={at('driver')}>
          <Select
            value={kind}
            onValueChange={(next) => {
              setKind(next);
              setOptions({});
            }}
            labels={{ placeholder: t('common.choose') }}
            options={drivers.map((d) => ({ value: d.name, label: d.name }))}
          />
        </Field>
      )}
      {driver && (
        <>
          <Field label={t('page.catalogue.name')} error={at('name')}>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          {fixed ? (
            <Address value={fixed} />
          ) : (
            <Field
              label={t('page.providers.address')}
              error={at('base_url')}
              help={unencrypted(address) ? t('page.providers.unencrypted') : undefined}
            >
              <Input
                type="url"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
              />
            </Field>
          )}
          {moved && (
            <p role="status" className="text-body text-danger">
              {t('page.providers.newAddress')}
            </p>
          )}
          <Field label={t('page.providers.secret')} error={at('secret')}>
            <SecretInput
              key={`${field} ${moved}`}
              saved={provider !== undefined && !moved}
              onValueChange={(value) => {
                secret.current = value;
                setTyped(value !== '');
              }}
              labels={{
                saved: t('page.providers.secretSet'),
                replace: t('page.providers.replace'),
                keep: t('page.providers.keep'),
              }}
            />
          </Field>
          {(driver.options ?? []).map((option) => (
            <Field key={option.name} label={option.label} error={at('options')}>
              <Input
                required={option.required}
                value={options[option.name] ?? ''}
                onChange={(event) => setOptions({ ...options, [option.name]: event.target.value })}
              />
            </Field>
          ))}
          <Field label={t('page.providers.rpm')} error={at('rpm')}>
            <Input inputMode="numeric" value={rpm} onChange={(e) => setRpm(e.target.value)} />
          </Field>
          <Field label={t('page.providers.tpm')} error={at('tpm')}>
            <Input inputMode="numeric" value={tpm} onChange={(e) => setTpm(e.target.value)} />
          </Field>
          <Field label={t('page.providers.window')} error={at('budget_window')}>
            <Select
              value={per}
              onValueChange={setPer}
              options={[NONE, ...windows].map((value) => ({
                value,
                label: t(`page.providers.window_${value}`),
              }))}
            />
          </Field>
          {per !== NONE && (
            <Field label={t('page.providers.budget')} error={at('budget_credits')}>
              <MoneyInput
                value={budget}
                onValueChange={(credits, error) => {
                  setBudget(credits);
                  setBadBudget(error !== null);
                }}
              />
            </Field>
          )}
          <Switch
            label={t('page.catalogue.enabled')}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </>
      )}
      <Refusal error={write.error} />
    </FormDialog>
  );
}
