import { Button, Card, Field, Link, PageHeader, State, Textarea } from '@iraven/odin-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';

import { order, remove, tryGuard, useGuards, useNames } from '../../api/hooks/huginn';
import type { Guard, Name } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { dollars } from '../meter/amounts';
import { Caution, Facts, OnOff } from '../access/common';
import { Empty, PageState } from '../../shell/states';
import { Delete, DeleteDialog, Refusal, useWrite } from './common';
import { OrderList } from './OrderList';
import { chunkWarnings, readGuard } from './guard';
import { ObjectHeader } from '../../shell/ObjectHeader';

/** What a guard is, in words. */
function useSummary(names: Name[]) {
  const { t } = useTranslation();
  const w = (key: string) => t(`page.guards.${key}`);
  return (guard: Guard) => {
    const draft = readGuard(guard);
    if (!draft) return [w('unreadable')];
    const applies = draft.names.map((id) => names.find((n) => n.id === id)?.name ?? id);
    return [
      w(`kind_${draft.kind}`),
      w(`stage_${draft.stage}`),
      w(`action_${draft.action}`),
      applies.length ? applies.join(', ') : w('allNames'),
    ];
  };
}

export default function Guards({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const { id } = useParams();
  const navigate = useNavigate();
  const guards = useGuards();
  const names = useNames();
  const write = useWrite();
  const summary = useSummary(names.data ?? []);
  const mayWrite = me.can('huginn.guards.write');
  const [sent, setSent] = useState<string[]>();
  const [ending, setEnding] = useState<Guard>();
  const add = mayWrite ? (
    <Button variant="primary" onClick={() => void navigate('/guards/new')}>
      {t('page.guards.add')}
    </Button>
  ) : undefined;
  const addFirst = mayWrite && (
    <Button onClick={() => void navigate('/guards/new')}>{t('page.guards.add')}</Button>
  );

  const move = async (ids: string[]) => {
    if (write.working) return;
    setSent(ids);
    await write.run(() => order('guards', ids));
    setSent(undefined);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!guards.data?.some((one) => one.id === id) && (
        <PageHeader
          title={title}
          description={t('page.guards.text')}
          actions={id === undefined ? add : undefined}
        />
      )}
      <Refusal error={write.error} />
      <PageState
        query={guards}
        isEmpty={(all) => id === undefined && all.length === 0}
        empty={{
          title: t('page.guards.empty'),
          text: t('page.guards.emptyText'),
          action: addFirst,
        }}
        shape="table"
        what={t('page.guards.notRead')}
      >
        {(all) => {
          if (id !== undefined) {
            const opened = all.find((one) => one.id === id);
            return opened ? (
              <One
                title={title}
                key={opened.id}
                guard={opened}
                names={names.data ?? []}
                mayWrite={mayWrite}
              />
            ) : (
              <Empty text={t('page.catalogue.notHere')} />
            );
          }
          const listed = sent
            ? sent.flatMap((one) => all.filter((g) => g.id === one))
            : [...all].sort((a, b) => a.position - b.position);
          return (
            <Card title={t('page.guards.order')}>
              <OrderList
                items={listed}
                label={title}
                readOnly={!mayWrite}
                onOrder={(ids) => void move(ids)}
                state={(guard) => <OnOff on={guard.enabled} />}
                menu={(guard) => [
                  ...(readGuard(guard)
                    ? [
                        {
                          id: 'edit',
                          label: t('page.catalogue.edit'),
                          onSelect: () => void navigate(`/guards/${guard.id}/edit`),
                        },
                      ]
                    : []),
                  {
                    id: 'delete',
                    label: t('page.catalogue.delete'),
                    danger: true,
                    onSelect: () => setEnding(guard),
                  },
                ]}
              >
                {(guard) => (
                  <>
                    <h3 className="min-w-0 wrap-anywhere">
                      <Link asChild>
                        <RouterLink className="font-semibold" to={`/guards/${guard.id}`}>
                          {guard.title}
                        </RouterLink>
                      </Link>
                    </h3>
                    <p className="text-text-muted wrap-anywhere">{summary(guard).join(', ')}</p>
                  </>
                )}
              </OrderList>
            </Card>
          );
        }}
      </PageState>
      {ending && (
        <DeleteDialog
          name={ending.title}
          text={t('page.guards.deleteText')}
          onClose={() => setEnding(undefined)}
          onDelete={() => remove('guards', ending.id)}
        />
      )}
      {names.isError && <Refusal error={names.error} />}
    </div>
  );
}

function One(props: { guard: Guard; names: Name[]; mayWrite: boolean; title: string }) {
  const { guard, names, mayWrite, title } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const read = readGuard(guard);
  const applies = (read?.names ?? []).map((id) => names.find((n) => n.id === id)?.name ?? id);
  const w = (key: string) => t(`page.guards.${key}`);

  return (
    <section aria-label={guard.title} className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/guards', label: title }}
        id={guard.id}
        name={guard.title}
        line={<OnOff on={guard.enabled} />}
        actions={
          mayWrite &&
          read && (
            <Button onClick={() => void navigate(`/guards/${guard.id}/edit`)}>
              {t('page.catalogue.edit')}
            </Button>
          )
        }
      />
      <Card title={w('does')}>
        {read ? (
          <Facts
            of={[
              [w('kind'), w(`kind_${read.kind}`)],
              [w('stage'), w(`stage_${read.stage}`)],
              [w('action'), w(`action_${read.action}`)],
              [w('names'), applies.length ? applies.join(', ') : w('allNames')],
              ...(read.kind === 'pattern'
                ? [
                    [
                      w('looksFor'),
                      <ul key="finds" className="flex min-w-0 flex-col gap-2">
                        {read.detectors.map((one) => (
                          <li key={one} className="flex min-w-0 flex-col gap-1">
                            {one === 'max_chars'
                              ? t('page.guards.maxOf', { max: read.max })
                              : w(`detector_${one}`)}
                            {(one === 'words' || one === 'regex') && (
                              <pre
                                dir="auto"
                                className="rounded-row bg-well p-3 font-mono text-code break-all whitespace-pre-wrap"
                              >
                                {one === 'words' ? read.words : read.patterns}
                              </pre>
                            )}
                          </li>
                        ))}
                      </ul>,
                    ] satisfies [string, ReactNode],
                  ]
                : []),
            ]}
          />
        ) : (
          <>
            <p>{w('unreadable')}</p>
            <pre
              dir="ltr"
              className="rounded-row bg-well p-3 font-mono text-code break-all whitespace-pre-wrap"
            >
              {JSON.stringify(guard, null, 2)}
            </pre>
          </>
        )}
        {read?.action === 'mask' && <p className="text-text-muted">{w('maskNote')}</p>}
        {read?.stage === 'output' && (
          <>
            <p>{t('page.guards.streamed', { mode: w(`stream_${read.stream_mode}`) })}</p>
            {read.stream_mode === 'chunk' &&
              read.action !== 'flag' &&
              chunkWarnings(read).map((key) => <Caution key={key}>{w(key)}</Caution>)}
          </>
        )}
      </Card>
      {read?.kind === 'model' && (
        <Card title={w('judges')}>
          <ul className="flex min-w-0 flex-col gap-2 wrap-anywhere">
            <li>{t('page.guards.asks', { name: read.model })}</li>
            <li className="rounded-row bg-well p-3 whitespace-pre-wrap">{read.instruction}</li>
            <li>{w(read.stage === 'output' ? 'sendAnswer' : `send_${read.send}`)}</li>
            <li>{w(`onError_${read.on_error}`)}</li>
            <li className="text-text-muted">{w('ceilingRefuses')}</li>
          </ul>
        </Card>
      )}
      {mayWrite && read?.action === 'flag' && read.enabled && (
        <Card
          title={w('watching')}
          description={w(read.kind === 'model' ? 'watchingModel' : 'watchingText')}
        >
          <div className="flex flex-wrap gap-2">
            {(read.kind === 'model' ? (['refuse'] as const) : (['mask', 'refuse'] as const)).map(
              (action) => (
                <Button
                  key={action}
                  onClick={() => void navigate(`/guards/${guard.id}/edit?action=${action}`)}
                >
                  {w(action === 'mask' ? 'offerMask' : 'offerRefuse')}
                </Button>
              ),
            )}
          </div>
        </Card>
      )}
      {read?.kind === 'pattern' && <Try id={guard.id} />}
      {/* A model guard's try spends credits, so it takes the right to change guards. */}
      {read?.kind === 'model' && mayWrite && <Try id={guard.id} judge={read.model} />}
      {mayWrite && (
        <Card
          title={w('delete')}
          description={w('deleteText')}
          actions={
            <Delete
              variant="danger"
              name={guard.title}
              text={w('deleteText')}
              onDelete={() => remove('guards', guard.id)}
              onDone={() => void navigate('/guards')}
            />
          }
        />
      )}
    </section>
  );
}

/** Runs the guard on a text. The text stays in this form and goes into the request, nowhere else. */
function Try({ id, judge }: { id: string; judge?: string }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof tryGuard>>>();
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState(false);

  return (
    <Card title={t('page.guards.try')}>
      <form
        data-stays
        aria-label={t('page.guards.try')}
        className="flex min-w-0 flex-col gap-4"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          if (working) return;
          setWorking(true);
          setError(undefined);
          setResult(undefined);
          tryGuard(id, text)
            .then(setResult, setError)
            .finally(() => setWorking(false));
        }}
      >
        <Field
          label={t('page.guards.tryLabel')}
          help={
            judge === undefined
              ? t('page.guards.tryHelp')
              : t('page.guards.tryModelHelp', { name: judge })
          }
        >
          <Textarea dir="auto" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <span>
          <Button type="submit" loading={working}>
            {t('page.guards.tryIt')}
          </Button>
        </span>
        <Refusal error={error} />
        {result && 'allow' in result && (
          <div role="status" className="flex min-w-0 flex-col gap-2">
            <State tone={result.allow ? 'success' : 'warning'}>
              {t(result.allow ? 'page.guards.allowed' : 'page.guards.fired')}
            </State>
            {result.reason && (
              <p className="text-body wrap-anywhere">
                {t('page.guards.reason', { reason: result.reason })}
              </p>
            )}
            <p className="text-body">
              {t('page.guards.tryCost', {
                cost: dollars(result.credits, t('page.meter.tooLarge')),
              })}
            </p>
          </div>
        )}
        {result && 'fired' in result && (
          <div role="status" className="flex min-w-0 flex-col gap-2">
            <State tone={result.fired ? 'warning' : 'success'}>
              {t(result.fired ? 'page.guards.fired' : 'page.guards.clean')}
            </State>
            <ul className="text-body">
              {result.finds.map((one) => (
                <li key={one.detector}>
                  {t('page.guards.find', {
                    detector: t(`page.guards.detector_${one.detector}`),
                    count: one.count,
                  })}
                </li>
              ))}
            </ul>
            <p className="text-body">{t('page.guards.masked')}</p>
            <pre
              dir="auto"
              className="rounded-row bg-well p-3 font-mono text-code break-all whitespace-pre-wrap"
            >
              {result.masked}
            </pre>
          </div>
        )}
      </form>
    </Card>
  );
}
