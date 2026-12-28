import { locale } from '../../locale';
// Webhook endpoints and what was sent to them.
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Field,
  Input,
  PageHeader,
  SecretOnce,
  Section,
  State,
  Switch,
  TagInput,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useParams } from 'react-router';

import { api, ApiError } from '../../api/client';
import { detail, errorLabels, shown } from '../../api/errors';
import type { components, operations } from '../../api/generated/odin';
import { useMember } from '../../auth/useMember';
import { changedList, sameEntries } from '../../auth/changes';
import { useProof } from '../../auth/useProof';
import { PageState } from '../../shell/states';
import { Actions, Failure, Told, useSend } from '../installer/common';
import { Moment, moment, titled } from './Moment';
import { ObjectHeader } from '../../shell/ObjectHeader';

type Webhook = components['schemas']['Webhook'];
type WebhookList = { webhooks: Webhook[] };
type DeliveryList =
  operations['listWebhookDeliveries']['responses'][200]['content']['application/json'];

type Delivery = DeliveryList['deliveries'][number];

const base = '/odin/v1/webhooks';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;
const key = ['odin', 'webhooks'] as const;

/** The server refused the address itself. */
const badAddress = (error: unknown) =>
  error instanceof ApiError &&
  error.code === 'invalid_request' &&
  detail(error.details, 'field') === 'url';

const delivered = (status: number) => status >= 200 && status < 300;

/** Always in seconds, so that the digits of a column can be compared. */
const inSeconds = (t: TFunction, ms: number) =>
  t('common.seconds', {
    value: new Intl.NumberFormat(locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(ms / 1000),
  });

/** How long a call took. Of a webhook that may reach inside, only who may change settings hears it. */
function useTook(hidden: boolean) {
  const { t } = useTranslation();
  const me = useMember();
  return (ms: number) =>
    hidden && ms === 0 && !me.can('odin.settings.write')
      ? t('page.webhooks.tookHidden')
      : t('page.webhooks.took', { ms: inSeconds(t, ms) });
}

/** Why a call did not succeed, in words. */
function useFault() {
  const { t } = useTranslation();
  return (status: number) =>
    delivered(status)
      ? t('page.webhooks.ok', { status })
      : status === 0
        ? t('page.webhooks.noAnswer')
        : t('page.webhooks.badStatus', { status });
}

export default function Webhooks({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const client = useQueryClient();
  const { id } = useParams();
  // Held only until its dialog closes, and never in the cache of queries.
  const [secret, setSecret] = useState<string | null>(null);
  const hooks = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<WebhookList>('GET', base, { signal }),
  });
  const may = me.can('odin.webhooks.write');
  const reload = async () => void (await client.invalidateQueries({ queryKey: key }));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!hooks.data?.webhooks.some((hook) => hook.id === id) && (
        <PageHeader title={title} description={t('page.webhooks.text')} />
      )}
      {!may && (
        <p className="text-body text-text-muted">
          {t('page.settings.needs', { role: t('common.role.developer') })}
        </p>
      )}
      {id && !hooks.data?.webhooks.some((hook) => hook.id === id) && (
        <p className="text-body">
          <RouterLink to="/webhooks" className="text-link underline">
            {t('page.webhooks.all')}
          </RouterLink>
        </p>
      )}
      <div className={id ? 'contents' : 'grid min-w-0 items-start gap-5 wide:grid-cols-2'}>
        {may && !id && <Create onSecret={setSecret} reload={reload} />}
        <PageState
          query={hooks}
          isEmpty={(data) => data.webhooks.length === 0}
          empty={{
            title: t('page.webhooks.empty'),
            text: t(may ? 'page.webhooks.emptyText' : 'page.webhooks.emptyRead'),
          }}
        >
          {(data) =>
            data.webhooks
              .filter((hook) => !id || hook.id === id)
              .map((hook) => (
                <One
                  {...(id && { list: title })}
                  key={hook.id}
                  hook={hook}
                  may={may}
                  deliveries={hook.id === id}
                  onSecret={setSecret}
                  reload={reload}
                />
              ))
          }
        </PageState>
      </div>
      <SecretOnce
        secret={secret}
        onClose={() => setSecret(null)}
        labels={{
          title: t('page.webhooks.secretTitle'),
          warning: t('page.webhooks.secretWarning'),
          secret: t('page.webhooks.secret'),
          copy: t('page.webhooks.copy'),
          copied: t('common.copied'),
          copyFailed: t('common.copyFailed'),
          done: t('page.webhooks.done'),
        }}
      />
    </div>
  );
}

function Types({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation();
  return (
    <Field label={t('page.webhooks.types')} help={t('page.webhooks.typesHelp')}>
      <TagInput
        value={value}
        onValueChange={onChange}
        labels={{
          remove: t('common.remove'),
          duplicate: t('page.settings.duplicate'),
          empty: t('common.none'),
        }}
      />
    </Field>
  );
}

function Create({
  onSecret,
  reload,
}: {
  onSecret: (secret: string) => void;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const { busy, error, send } = useSend();
  const prove = useProof();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send('make', async () => {
      const changes = [
        { label: t('page.webhooks.make'), value: url },
        { label: t('page.webhooks.types'), value: types.join(', ') },
      ];
      const made = await prove(changes, () => api<Webhook>('POST', base, { body: { url, types } }));
      if (made.secret) onSecret(made.secret);
      setUrl('');
      setTypes([]);
      await reload();
    });
  };
  return (
    <Card
      className={titled}
      title={t('page.webhooks.make')}
      description={t('page.webhooks.makeText')}
    >
      <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4 *:max-w-full">
        <Field
          label={t('page.webhooks.url')}
          error={badAddress(error) ? t('page.webhooks.badAddress') : undefined}
        >
          <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <Types value={types} onChange={setTypes} />
        {error && !badAddress(error) && <Failure error={error} />}
        <Actions>
          <Button
            type="submit"
            variant="primary"
            loading={busy !== undefined}
            disabled={!url || types.length === 0 || busy !== undefined}
          >
            {t('page.webhooks.make')}
          </Button>
        </Actions>
      </form>
    </Card>
  );
}

function One({
  hook,
  may,
  deliveries,
  onSecret,
  reload,
  list,
}: {
  /** The word of the list, on the page of one webhook. */
  list?: string;
  hook: Webhook;
  may: boolean;
  deliveries: boolean;
  onSecret: (secret: string) => void;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const fault = useFault();
  const took = useTook(hook.may_reach_inside);
  // Undefined is "as the server has it": what is typed outlives a read and a conflict.
  const [url, setUrl] = useState<string>();
  const [types, setTypes] = useState<string[]>();
  // The types only choose what is sent, so another order of them is no change.
  const newTypes = types && !sameEntries(hook.types, types) ? types : undefined;
  const [result, setResult] = useState<{ ok: boolean; text: string }>();
  const [conflict, setConflict] = useState(false);
  const { busy, error, send } = useSend();
  const prove = useProof();
  const path = one(hook.id);
  const act = (words: string) => ({ label: hook.url, value: words });

  const change = (what: string, body: { url?: string; types?: string[]; enabled?: boolean }) =>
    void send(what, async () => {
      setConflict(false);
      try {
        const changes = [
          ...(body.url === undefined ? [] : [act(`${t('page.webhooks.url')}: ${body.url}`)]),
          ...(body.types
            ? changedList(t, t('page.webhooks.types'), hook.types, body.types).map((one) =>
                act(t('page.proof.change', { ...one })),
              )
            : []),
          ...(body.enabled === undefined
            ? []
            : [act(t(body.enabled ? 'page.webhooks.on' : 'page.webhooks.off'))]),
        ];
        await prove(changes, () =>
          api<unknown>('PATCH', path, { body: { ...body, version: hook.version } }),
        );
      } catch (thrown) {
        if (thrown instanceof ApiError && thrown.code === 'version_conflict') {
          setConflict(true);
          await reload();
          return;
        }
        throw thrown;
      }
      if (body.url !== undefined || body.types !== undefined) {
        setUrl(undefined);
        setTypes(undefined);
      }
      await reload();
    });
  const test = () =>
    void send('test', async () => {
      setResult(undefined);
      const answer = await api<{ status: number; duration_ms: number }>('POST', `${path}/test`);
      setResult({
        ok: delivered(answer.status),
        text: `${fault(answer.status)} ${took(answer.duration_ms)}`,
      });
      await reload();
    });
  const renew = () =>
    send('secret', async () => {
      const answer = await prove([act(t('page.webhooks.newSecret'))], () =>
        api<{ secret: string }>('POST', `${path}/secret`),
      );
      onSecret(answer.secret);
    });
  const remove = () =>
    send('delete', async () => {
      await prove([act(t('page.webhooks.deleteIt'))], () => api<unknown>('DELETE', path));
      await reload();
    });
  const since = hook.failing_since ? moment(hook.failing_since) : '';

  const state = (
    <State tone={hook.enabled ? (since ? 'warning' : 'success') : 'info'}>
      {t(hook.enabled ? 'page.webhooks.on' : 'page.webhooks.off')}
    </State>
  );
  // What cannot be taken back stands apart, with what it costs.
  const end = may && (
    <div className="mt-4 flex min-w-0 flex-col gap-4 border-t border-border pt-4">
      <div className="flex min-w-0 items-center justify-between gap-3 *:last:shrink-0 max-md:flex-wrap">
        <p className="min-w-0 text-small text-text-muted">{t('page.webhooks.newSecretText')}</p>
        <ConfirmDialog
          title={t('page.webhooks.newSecret')}
          description={t('page.webhooks.newSecretText')}
          name={hook.id}
          trigger={<Button>{t('page.webhooks.newSecret')}</Button>}
          onConfirm={renew}
          labels={{
            prompt: (name) => t('common.typeToConfirm', { name }),
            confirm: t('page.webhooks.newSecret'),
            cancel: t('common.cancel'),
            close: t('common.close'),
          }}
        />
      </div>
      <div className="flex min-w-0 items-center justify-between gap-3 *:last:shrink-0 max-md:flex-wrap">
        <p className="min-w-0 text-small text-text-muted">{t('page.webhooks.deleteText')}</p>
        <ConfirmDialog
          title={t('page.webhooks.deleteAsk')}
          description={t('page.webhooks.deleteText')}
          name={hook.id}
          trigger={<Button variant="danger">{t('page.webhooks.deleteIt')}</Button>}
          onConfirm={remove}
          labels={{
            prompt: (name) => t('common.typeToConfirm', { name }),
            confirm: t('page.webhooks.deleteIt'),
            cancel: t('common.cancel'),
            close: t('common.close'),
          }}
        />
      </div>
    </div>
  );
  const body = (
    <div data-keeps className="contents">
      <p className="text-body wrap-anywhere text-text-muted">
        {t(hook.may_reach_inside ? 'page.webhooks.inside' : 'page.webhooks.outside')}
        {hook.url_shortened && ` ${t('page.webhooks.shortened')}`}
      </p>
      {since && (
        <Told tone="warning" word={t('page.webhooks.failingWord')}>
          {t(hook.enabled ? 'page.webhooks.failing' : 'page.webhooks.switchedOff', { since })}
        </Told>
      )}
      {may ? (
        <div className="flex min-w-0 flex-col gap-4 *:max-w-full">
          <div data-stays className="contents">
            <Switch
              label={t('page.webhooks.enabled')}
              checked={hook.enabled}
              disabled={busy !== undefined}
              onCheckedChange={(enabled) => change('switch', { enabled })}
            />
          </div>
          <Field
            label={t('page.webhooks.url')}
            error={badAddress(error) ? t('page.webhooks.badAddress') : undefined}
          >
            <Input value={url ?? hook.url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <Types value={types ?? hook.types} onChange={setTypes} />
          {conflict && (
            <Told tone="warning" word={t('page.install.changed')}>
              {t('page.settings.conflict')}
            </Told>
          )}
        </div>
      ) : (
        <p className="text-small wrap-anywhere text-text-muted">{hook.types.join(', ')}</p>
      )}
      {result && (
        <Told
          tone={result.ok ? 'success' : 'warning'}
          word={t(result.ok ? 'page.webhooks.delivered' : 'page.webhooks.undelivered')}
        >
          {result.text}
        </Told>
      )}
      {error && !(may && badAddress(error)) && <Failure error={error} />}
      {may && (
        <Actions>
          <Button
            variant={list === undefined ? 'secondary' : 'primary'}
            disabled={(url === undefined && newTypes === undefined) || busy !== undefined}
            onClick={() =>
              change('save', {
                ...(url !== undefined && { url }),
                ...(newTypes && { types: newTypes }),
              })
            }
          >
            {t('page.webhooks.save')}
          </Button>
          <Button data-stays loading={busy === 'test'} disabled={busy !== undefined} onClick={test}>
            {t('page.webhooks.test')}
          </Button>
        </Actions>
      )}
      {end}
    </div>
  );
  if (list === undefined) {
    return (
      <Card
        className={titled}
        title={hook.url}
        actions={
          <>
            {state}
            <RouterLink
              to={`/webhooks/${encodeURIComponent(hook.id)}`}
              className="text-body text-link underline"
            >
              {t('page.webhooks.deliveries')}
            </RouterLink>
          </>
        }
      >
        {body}
      </Card>
    );
  }
  return (
    <section aria-label={hook.url} className="flex min-w-0 flex-col gap-5">
      <ObjectHeader
        list={{ to: '/webhooks', label: list }}
        id={hook.id}
        name={hook.url}
        line={state}
      />
      <Card className="max-w-(--width-read)">{body}</Card>
      {deliveries && <Deliveries id={hook.id} inside={hook.may_reach_inside} />}
    </section>
  );
}

function Deliveries({ id, inside }: { id: string; inside: boolean }) {
  const { t, i18n } = useTranslation();
  const took = useTook(inside);
  const list = useQuery({
    queryKey: [...key, id, 'deliveries'],
    queryFn: ({ signal }) => api<DeliveryList>('GET', `${one(id)}/deliveries`, { signal }),
  });
  const label = t('page.webhooks.deliveries');
  const columns: ColumnDef<Delivery>[] = [
    {
      id: 'at',
      header: t('page.events.at'),
      cell: ({ row }) => <Moment at={row.original.at} />,
      onCard: 'title',
    },
    {
      id: 'result',
      header: t('page.webhooks.result'),
      cell: ({ row }) => {
        const ok = delivered(row.original.status);
        return (
          <State tone={ok ? 'success' : 'danger'}>
            {t(ok ? 'page.webhooks.delivered' : 'page.webhooks.undelivered')}
          </State>
        );
      },
      onCard: 'state',
    },
    {
      id: 'status',
      header: t('page.webhooks.answer'),
      cell: ({ row }) =>
        row.original.status === 0
          ? t('page.webhooks.noAnswerShort')
          : t('page.webhooks.statusShort', { status: row.original.status }),
      onCard: 'plain',
    },
    {
      id: 'took',
      header: t('page.webhooks.tookLabel'),
      cell: ({ row }) => took(row.original.duration_ms).replace(/\.$/, ''),
      align: 'end',
      onCard: 'end',
    },
    {
      id: 'tries',
      header: t('page.webhooks.triesLabel'),
      cell: ({ row }) => row.original.tries.toLocaleString(i18n.language),
      align: 'end',
    },
  ];
  return (
    <Section title={label}>
      <DataTable
        columns={columns}
        rows={list.data?.deliveries ?? []}
        rowId={(call) => call.id}
        loading={list.isPending}
        {...(list.error && { error: shown(i18n, list.error) })}
        onRetry={() => void list.refetch()}
        empty={{
          title: t('page.webhooks.noDeliveries'),
          text: t('page.webhooks.noDeliveriesText'),
        }}
        labels={{ table: label, error: errorLabels(t) }}
      />
    </Section>
  );
}
