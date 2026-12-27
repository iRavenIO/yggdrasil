// One ceiling, new or stored, with what is used of it beside the form.
import {
  Button,
  EffectPanel,
  Field,
  Input,
  MoneyInput,
  PageHeader,
  Select,
  Switch,
} from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import {
  changeMeter,
  createMeter,
  useCeilings,
  useCeilingState,
  useRefresh,
} from '../../api/hooks/huginn';
import type { Ceiling, Cell } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { Changes, useDraft } from '../../shell/editing';
import type { Stored } from '../../shell/editing';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { TodayUse } from '../../shell/TodayUse';
import type { TodayUseProps } from '../../shell/TodayUse';
import { Refusal, useFieldError, whole } from '../models/common';
import { OnOff } from '../access/common';
import { dollars, exact } from './amounts';
import { About } from './CeilingAbout';
import { clock, levelOf, raisedNow } from './pace';
import { RaiseEditor } from './RaiseEditor';
import { UseBar } from './UseBar';
import { ceilingKinds, named, useSubject, windows } from './subjects';

interface Value {
  kind: string;
  subject: string;
  window: string;
  limit: number | null;
  warn: string;
  enabled: boolean;
}

const blank: Value = {
  kind: 'installation',
  subject: '',
  window: 'month',
  limit: null,
  warn: '80',
  enabled: true,
};

const read = (one: Ceiling): Value => ({
  kind: one.subject_kind,
  subject: one.subject_id,
  window: one.window,
  limit: one.limit_credits,
  warn: String(one.warn_percent),
  enabled: one.enabled,
});

export default function CeilingEditor({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const ceilings = useCeilings();
  if (id === undefined) return <Editor title={title} stored={{ version: 0, value: blank }} />;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {/* A page has its heading also while the object is read, and when it cannot be. */}
      {!ceilings.data && <PageHeader title={title} />}
      <PageState query={ceilings} isEmpty={() => false} empty={{ text: '' }}>
        {(all) => {
          const one = all.find((ceiling) => ceiling.id === id);
          return one ? (
            <One key={one.id} title={title} one={one} />
          ) : (
            <Missing back="/ceilings" title={title} text={t('page.catalogue.notHere')} />
          );
        }}
      </PageState>
    </div>
  );
}

/**
 * One stored ceiling: how it stands, then what may be done. When it is full, raising it for a time
 * comes first; changing the limit for good is the other choice. A reader has neither.
 */
function One({ title, one }: { title: string; one: Ceiling }) {
  const { t } = useTranslation();
  const me = useMember();
  const [params] = useSearchParams();
  const [chosen, setChosen] = useState<'raise' | 'limit' | undefined>(
    params.has('raise') ? 'raise' : undefined,
  );
  const state = useCeilingState(me.can('huginn.ceilings.read'));
  const cell = state.data?.cells.find((each) => each.ceiling === one.id);
  const subject = useSubject([one.subject_id]);
  const who = subject(one.subject_kind, one.subject_id);
  const name = t('page.ceilings.title', {
    name: who,
    window: t(`page.ceilings.each.${one.window}`, { defaultValue: one.window }),
  });
  const mayWrite = me.can('huginn.ceilings.write');
  const mayRaise = mayWrite && cell !== undefined && one.enabled;
  const full = levelOf(one, cell) === 'full';
  const mode = chosen ?? (mayRaise && full ? 'raise' : 'limit');
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ObjectHeader
        list={{ to: '/ceilings', label: t('nav.ceilings') }}
        id={one.id}
        name={name}
        line={<OnOff on={one.enabled} />}
      />
      <About one={one} cell={cell} name={who}>
        {mayRaise && mode === 'raise' && <RaiseEditor one={one} cell={cell} name={who} />}
        {mayRaise && (
          <div className="flex min-w-0 flex-wrap gap-2">
            {mode === 'limit' ? (
              <Button variant={full ? 'primary' : 'secondary'} onClick={() => setChosen('raise')}>
                {t('page.ceilings.raiseForTime')}
              </Button>
            ) : (
              <Button onClick={() => setChosen('limit')}>{t('page.ceilings.forGood')}</Button>
            )}
          </div>
        )}
      </About>
      {mayWrite && mode === 'limit' && !state.isPending && (
        <Editor title={title} opened={one} stored={{ version: one.version, value: read(one) }} />
      )}
    </div>
  );
}

/** Whose calls of today count against a ceiling; nothing for a default, which each has alone. */
function counted(value: Value): TodayUseProps | undefined {
  if (value.kind === 'installation') return {};
  const id = value.subject.trim();
  if (!id) return undefined;
  if (value.kind === 'group') return { filter: { group: id } };
  if (value.kind === 'user') return { filter: { user: id } };
  if (value.kind === 'key') return { filter: { key: id } };
  return undefined;
}

function Editor({
  title,
  opened,
  stored,
}: {
  title: string;
  opened?: Ceiling;
  stored: Stored<Value>;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const me = useMember();
  const refresh = useRefresh();
  const draft = useDraft(stored);
  const { value } = draft;
  const state = useCeilingState(me.can('huginn.ceilings.read'));
  const cell = opened && state.data?.cells.find((one) => one.ceiling === opened.id);
  const [error, setError] = useState<unknown>();
  const at = useFieldError(error);
  const [open, setOpen] = useState<string[]>([]);
  const tooLarge = t('page.meter.tooLarge');
  const money = (credits: number | null) =>
    credits === null ? t('common.none') : dollars(credits, tooLarge);
  const windowWord = (window: string) =>
    t(`page.ceilings.window.${window}`, { defaultValue: window });
  const percent = whole(value.warn);
  const badWarn = percent === undefined || percent < 1 || percent > 100;
  const set = (part: Partial<Value>) => {
    draft.set({ ...value, ...part });
    setOpen([]);
  };
  const need = (key: string) => (open.includes(key) ? t(`page.ceilings.${key}`) : undefined);
  const used = cell && [cell.settled, cell.held].every(exact) ? cell : undefined;
  // While a raise holds, a change of the ordinary limit does nothing to today.
  const raised = opened !== undefined && raisedNow(opened);
  // A limit that reaches the raised one takes the raise away, and then holds at once.
  const changed = value.limit !== null && value.limit !== stored.value.limit;
  const ends =
    raised && changed && value.limit !== null && value.limit >= (opened.raised_credits ?? 0);
  const below =
    value.enabled &&
    (!raised || ends) &&
    used !== undefined &&
    value.limit !== null &&
    exact(value.limit) &&
    BigInt(value.limit) < BigInt(used.settled) + BigInt(used.held);
  const today = counted(value);

  const bar = (of: Cell, limit: number, label: string) => (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 className="text-body font-semibold">{label}</h3>
      <UseBar cell={{ ...of, limit_credits: limit }} warn={percent ?? 80} label={label} />
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {!opened && (
        <ObjectHeader
          list={{ to: '/ceilings', label: t('nav.ceilings') }}
          name={t('page.ceilings.add')}
        />
      )}
      <EffectPanel
        title={t('change.effect')}
        effect={
          <>
            {cell &&
              bar(
                cell,
                raised ? cell.limit_credits : (stored.value.limit ?? cell.limit_credits),
                t('page.ceilings.now'),
              )}
            {cell &&
              (!raised || ends) &&
              value.limit !== null &&
              value.limit !== stored.value.limit &&
              bar(cell, value.limit, t('page.ceilings.after'))}
            {raised && changed && (
              <p role="status" className="text-body">
                {ends
                  ? t('page.ceilings.raiseEnds')
                  : t('page.ceilings.raiseStays', {
                      until: clock(i18n.language, opened.raised_until!),
                    })}
              </p>
            )}
            {opened && !cell && (
              <p className="text-body text-text-muted">{t('page.ceilings.usedUnknown')}</p>
            )}
            {!value.enabled && <p className="text-body">{t('page.ceilings.notCounted')}</p>}
            {value.kind.endsWith('_default') && (
              <p className="text-body">{t('page.ceilings.perSubject')}</p>
            )}
            {below && (
              <p role="status" className="text-body text-warning">
                {t('page.ceilings.below')}
              </p>
            )}
            {today && <TodayUse {...today} />}
          </>
        }
      >
        <form
          aria-label={title}
          className="flex min-w-0 flex-col gap-3"
          noValidate
          onSubmit={(event) => event.preventDefault()}
        >
          {!opened && (
            <>
              <Field label={t('page.ceilings.subject')} error={at('subject_kind')}>
                <Select
                  value={value.kind}
                  onValueChange={(kind) => set({ kind })}
                  options={ceilingKinds.map((kind) => ({
                    value: kind,
                    label: t(`page.ceilings.kind.${kind}`),
                  }))}
                />
              </Field>
              {named(value.kind) && (
                <Field
                  label={t('page.ceilings.subjectId')}
                  error={need('needSubject') ?? at('subject_id')}
                >
                  <Input value={value.subject} onChange={(e) => set({ subject: e.target.value })} />
                </Field>
              )}
              <Field label={t('page.ceilings.windowHead')} error={at('window')}>
                <Select
                  value={value.window}
                  onValueChange={(window) => set({ window })}
                  options={windows.map((window) => ({ value: window, label: windowWord(window) }))}
                />
              </Field>
            </>
          )}
          <Field label={t('page.ceilings.limit')} error={need('needLimit') ?? at('limit_credits')}>
            <MoneyInput
              key={draft.key}
              defaultValue={value.limit}
              onValueChange={(limit) => set({ limit })}
            />
          </Field>
          <Field label={t('page.ceilings.warn')} error={need('needWarn') ?? at('warn_percent')}>
            <Input
              inputMode="numeric"
              value={value.warn}
              onChange={(e) => set({ warn: e.target.value })}
            />
          </Field>
          <Switch
            label={t('page.catalogue.enabled')}
            checked={value.enabled}
            onCheckedChange={(enabled) => set({ enabled })}
          />
          <Refusal error={error} />
        </form>
      </EffectPanel>
      <Changes
        draft={draft}
        isNew={!opened}
        objectId={opened?.id}
        refresh={refresh}
        onError={setError}
        describe={(one) => [
          ...(opened
            ? []
            : [
                {
                  id: 'subject',
                  label: t('page.ceilings.subject'),
                  text: `${t(`page.ceilings.kind.${one.kind}`)} ${named(one.kind) ? one.subject : ''}`,
                },
                {
                  id: 'window',
                  label: t('page.ceilings.windowHead'),
                  text: windowWord(one.window),
                },
              ]),
          { id: 'limit', label: t('page.ceilings.limit'), text: money(one.limit) },
          {
            id: 'warn',
            label: t('page.ceilings.warn'),
            text: t('page.ceilings.percent', { value: one.warn }),
          },
          {
            id: 'state',
            label: t('page.catalogue.state'),
            text: t(one.enabled ? 'common.on' : 'common.off'),
          },
        ]}
        action={(before, after) => {
          const limit = money(after.limit);
          if (!opened) return t('page.ceilings.addAction', { limit });
          if (after.limit !== null && before.limit !== null && after.limit !== before.limit)
            return t(after.limit > before.limit ? 'page.ceilings.raise' : 'page.ceilings.lower', {
              limit,
            });
          if (before.enabled !== after.enabled)
            return t(after.enabled ? 'page.ceilings.onAction' : 'page.ceilings.offAction');
          if (before.warn !== after.warn)
            return t('page.ceilings.warnAction', { value: after.warn });
          return t('page.ceilings.saveAction');
        }}
        ready={() => {
          const wanting = [
            ...(value.limit === null ? ['needLimit'] : []),
            ...(badWarn ? ['needWarn'] : []),
            ...(!opened && named(value.kind) && !value.subject.trim() ? ['needSubject'] : []),
          ];
          setOpen(wanting);
          return wanting.length === 0;
        }}
        write={async (one, version, from) => {
          const rest = { warn_percent: whole(one.warn), enabled: one.enabled };
          if (!opened) {
            await createMeter('ceilings', {
              subject_kind: one.kind,
              ...(named(one.kind) && { subject_id: one.subject.trim() }),
              window: one.window,
              limit_credits: one.limit,
              ...rest,
            });
            return {};
          }
          // A limit that was not changed is not sent: a large one would be sent rounded.
          return await changeMeter('ceilings', opened.id, {
            version,
            ...(one.limit !== null && one.limit !== from.limit && { limit_credits: one.limit }),
            ...rest,
          });
        }}
        onSaved={() => {
          if (!opened) void navigate('/ceilings');
        }}
      />
    </div>
  );
}
