// Publishing changes the data of every user of the template: the page says what will happen and to
// how many spaces, shows a try first, and asks once.
import { Button, Card, Dialog, Field, Input, Progress, State, Switch } from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../../api/client';
import { useSetting } from '../../../api/hooks/odin';
import {
  POLL,
  templateKeys,
  templateRoute,
  useFailed,
  useSpaceCount,
} from '../../../api/hooks/templates';
import type { Change, Step, Version } from '../../../api/hooks/templates';
import { duration } from '../../../shell/duration';
import { LeaveGuard } from '../../../shell/editing';
import { useAct } from '../../access/useAct';
import { clean, hidden, Steps } from './Steps';
import { useReason, useRefused } from './why';

interface Props {
  id: string;
  /** Undefined while the list of templates could not say it. */
  kind: 'user' | 'shared' | undefined;
  versions: Version[];
  may: boolean;
}

const tones = { draft: 'info', waiting: 'warning', active: 'success', past: 'off' } as const;

/** A change of the template, and what it refused; the list is read again whatever happened. */
function useChange() {
  const client = useQueryClient();
  const refused = useRefused();
  const { act, busy, error } = useAct();
  return {
    busy,
    refused: error ? refused(error) : '',
    conflict: error instanceof ApiError && error.code === 'version_conflict',
    /** `after` runs when the work was done and the list has been read again. */
    run: (work: () => Promise<unknown>, after?: () => void) =>
      void act(async () => {
        try {
          await work();
        } finally {
          await client.invalidateQueries({ queryKey: templateKeys });
        }
        after?.();
      }),
  };
}

function Refusal({ change }: { change: ReturnType<typeof useChange> }) {
  const { t } = useTranslation();
  if (!change.refused) return null;
  return (
    <p role="alert" className="text-body text-danger wrap-anywhere">
      {change.conflict ? t('page.templates.conflict') : change.refused}
    </p>
  );
}

/** For how long the list is read again after work that the server does by itself was asked for. */
const WATCHED = 12;

export function VersionsOf({ id, kind, versions, may }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const draft = versions.find((one) => one.state === 'draft');
  const active = versions.find((one) => one.state === 'active');
  const waiting = versions.find((one) => one.state === 'waiting');
  const change = useChange();
  const [adding, setAdding] = useState(false);
  /** Counts the publishings: after one the form starts anew, with nothing typed and nothing tried. */
  const [round, setRound] = useState(0);
  /** Reads that are still to come after work was asked for. */
  const [watch, setWatch] = useState(0);
  const begun = () => setWatch(WATCHED);
  useEffect(() => {
    if (watch === 0) return;
    const next = setTimeout(() => {
      setWatch(watch - 1);
      void client.invalidateQueries({ queryKey: templateKeys });
    }, POLL);
    return () => clearTimeout(next);
  }, [client, watch]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {may && (
          <Button
            loading={change.busy}
            onClick={() => change.run(() => api('POST', templateRoute(id, 'catch-up')), begun)}
          >
            {t('page.templates.catchUp')}
          </Button>
        )}
        {may && !draft && !adding && (
          <Button variant="primary" onClick={() => setAdding(true)}>
            {t('page.templates.newDraft')}
          </Button>
        )}
      </div>
      {watch > 0 && <p role="status">{t('page.templates.begun')}</p>}
      <Refusal change={change} />
      {may && (
        <Draft
          key={round}
          id={id}
          kind={kind}
          draft={draft}
          adding={adding}
          active={active}
          waiting={waiting}
          onPublished={() => {
            setAdding(false);
            setRound((was) => was + 1);
          }}
        />
      )}
      {versions.map((one) => (
        <Card
          key={one.version}
          title={t('page.templates.version', { version: one.version })}
          actions={<State tone={tones[one.state]}>{t(`page.templates.state.${one.state}`)}</State>}
        >
          <div className="flex min-w-0 flex-col gap-3">
            {one.corrects !== undefined && (
              <p>{t('page.templates.corrects', { version: one.corrects })}</p>
            )}
            <ol className="flex min-w-0 flex-col gap-2">
              {(one.steps ?? []).map((step, at) => (
                <li key={at} className="wrap-anywhere">
                  <StepLine step={step} />
                </li>
              ))}
            </ol>
            {one.state === 'active' && one.spaces_done > 0 && (
              <p>{t('page.templates.reached', { count: one.spaces_done })}</p>
            )}
            {one.state === 'waiting' && active && (
              <Waiting next={one} active={active} kind={kind} />
            )}
            {(one.spaces_failed ?? 0) > 0 && (
              <FailedList id={id} version={one} may={may} onBegun={begun} />
            )}
          </div>
        </Card>
      ))}
    </>
  );
}

function StepLine({ step }: { step: Step }) {
  const { t } = useTranslation();
  const where =
    step.step === 'move' ? t('page.templates.moved', { from: step.from, to: step.to }) : step.path;
  const facts = [
    step.embed && t('page.templates.embeds'),
    step.dimension !== undefined && t('page.templates.dimensionIs', { number: step.dimension }),
    step.distance && t('page.templates.distanceIs', { distance: step.distance }),
  ].filter((one) => typeof one === 'string');
  const code = 'whitespace-pre-wrap font-mono text-small';
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p>{t('page.templates.line', { what: t(`page.templates.steps.${step.step}`), where })}</p>
      {step.text && <pre className={code}>{step.text}</pre>}
      {step.statements?.map((statement, at) => (
        <pre key={at} className={code}>
          {statement}
        </pre>
      ))}
      {step.unless && <p>{t('page.templates.skipped', { found: step.unless })}</p>}
      {facts.map((fact) => (
        <p key={fact}>{fact}</p>
      ))}
    </div>
  );
}

interface WaitingProps {
  next: Version;
  /** The one that spaces are being brought to: the server counts on its row. */
  active: Version;
  kind: Props['kind'];
}

function Waiting({ next, active, kind }: WaitingProps) {
  const { t } = useTranslation();
  const spaces = useSpaceCount(kind);
  const rate = useSetting('muninn.templates.catchup_per_second').data?.value;
  const done = active.spaces_done + active.spaces_failed;
  const total = Math.max(spaces.data?.count ?? 0, done);
  const left = typeof rate === 'number' && rate > 0 ? Math.ceil((total - done) / rate) : 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p>
        {t('page.templates.progress', {
          next: next.version,
          version: active.version,
          done: active.spaces_done,
          total,
        })}
      </p>
      {total > 0 && (
        <Progress
          label={t('page.templates.progressLabel')}
          value={Math.round((done / total) * 100)}
        />
      )}
      {left > 0 && <p>{t('page.templates.left', { time: duration(t, left * 1000) })}</p>}
    </div>
  );
}

interface FailedProps {
  id: string;
  version: Version;
  may: boolean;
  onBegun: () => void;
}

function FailedList({ id, version, may, onBegun }: FailedProps) {
  const { t } = useTranslation();
  const reason = useReason();
  const [cursor, setCursor] = useState('');
  const failed = useFailed(id, version.version, cursor);
  const change = useChange();
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-lead font-semibold">
        {t('page.templates.failed', { count: version.spaces_failed })}
      </h3>
      {failed.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-body text-danger">{t('page.templates.failedUnread')}</p>
          <Button loading={failed.isFetching} onClick={() => void failed.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      <ul className="flex min-w-0 flex-col gap-1">
        {(failed.data?.failed ?? []).map((one) => (
          <li key={one.user} className="wrap-anywhere">
            <code>{one.user}</code> {reason(one.reason)}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {failed.data?.cursor && (
          <Button onClick={() => setCursor(failed.data?.cursor ?? '')}>
            {t('page.templates.more')}
          </Button>
        )}
        {cursor && <Button onClick={() => setCursor('')}>{t('page.templates.first')}</Button>}
        {may && (
          <Button
            loading={change.busy}
            onClick={() =>
              change.run(
                () => api('POST', templateRoute(id, 'versions', version.version, 'retry')),
                onBegun,
              )
            }
          >
            {t('page.templates.retry')}
          </Button>
        )}
      </div>
      <Refusal change={change} />
    </div>
  );
}

interface DraftProps {
  id: string;
  kind: Props['kind'];
  draft: Version | undefined;
  /** "New draft" was pressed. */
  adding: boolean;
  active: Version | undefined;
  waiting: Version | undefined;
  onPublished: () => void;
}

/** What is sent for a draft, as one text: two that send the same are the same. */
const textOf = (steps: Step[], corrects: number | undefined) =>
  JSON.stringify({ steps: steps.map(clean), ...(corrects !== undefined && { corrects }) });

const firstSteps = (): Step[] => [{ step: 'folder', path: '' }];

/** The draft that the form began from; no revision where there was none. */
function baseOf(draft: Version | undefined) {
  const steps = draft?.steps ?? firstSteps();
  return {
    from: draft !== undefined,
    revision: draft?.revision,
    written: textOf(steps, draft?.corrects),
  };
}

function Draft({ id, kind, draft, adding, active, waiting, onPublished }: DraftProps) {
  const { t } = useTranslation();
  const spaces = useSpaceCount(kind);
  const before = waiting ?? active;
  const [steps, setSteps] = useState<Step[]>(() => draft?.steps ?? firstSteps());
  const [corrects, setCorrects] = useState(draft?.corrects !== undefined);
  const [base, setBase] = useState(() => baseOf(draft));
  const [space, setSpace] = useState('');
  /** What the try showed, and of which stored draft. */
  const [tried, setTried] = useState<{ changes: Change[]; of: string | undefined }>();
  const [asking, setAsking] = useState(false);
  const save = useChange();
  const trial = useChange();
  const publish = useChange();

  const correcting = corrects && before ? before.version : undefined;
  const body = {
    steps: steps.map(clean),
    ...(correcting !== undefined && { corrects: correcting }),
  };
  const written = textOf(steps, correcting);
  const kept = draft ? textOf(draft.steps ?? [], draft.corrects) : '';
  const untouched = textOf(steps, corrects ? before?.version : undefined) === base.written;
  /** What the member wrote and the server does not hold. */
  const dirty = !untouched && written !== kept;
  // Another draft is stored than the one the form began from, and it says something else.
  // A server without revisions is told apart by what it holds.
  const other =
    draft !== undefined &&
    (draft.revision !== base.revision || (draft.revision === undefined && kept !== base.written));
  const changed = other && written !== kept;
  const gone = draft === undefined && base.from;
  const behind = !base.from || base.revision !== draft?.revision || base.written !== kept;
  if (draft && written === kept && behind)
    setBase({ from: true, revision: draft.revision, written: kept });
  // The draft was published or removed elsewhere and nothing of the member's is lost.
  if (gone && !dirty) {
    setSteps(firstSteps());
    setCorrects(false);
    setBase(baseOf(undefined));
  }
  const unsaved = useRef(dirty);
  useEffect(() => {
    unsaved.current = dirty;
  }, [dirty]);

  const extra = (draft?.steps ?? []).some(hidden);
  const saved = draft !== undefined && !changed && written === kept && !extra;
  const shown = saved && tried !== undefined && tried.of === draft.revision ? tried : undefined;
  // Without a revision nobody can say that what was tried is what would be published.
  const unnamed = draft !== undefined && draft.revision === undefined;
  const fresh = unnamed ? undefined : shown;
  // What was asked about is no more what would be published.
  if (asking && !fresh) setAsking(false);
  const at = draft ? templateRoute(id, 'versions', draft.version) : '';
  const count = !spaces.data
    ? t('page.templates.unknownSpaces')
    : t(kind === 'shared' ? 'page.templates.sharedSpaces' : 'page.templates.userSpaces', {
        count: spaces.data.count,
      });
  const replaces = waiting !== undefined && correcting === waiting.version;

  const take = () => {
    setSteps(draft?.steps ?? firstSteps());
    setCorrects(draft?.corrects !== undefined);
    setBase(baseOf(draft));
  };

  const guard = (
    <LeaveGuard
      unsaved={unsaved}
      onLeave={() => (unsaved.current = false)}
      text={t('page.templates.leave')}
    />
  );
  if (!draft && !adding && !dirty) return guard;

  return (
    <Card
      title={t(draft ? 'page.templates.draft' : 'page.templates.newDraft')}
      description={t('page.templates.draftText')}
    >
      {guard}
      <div className="flex min-w-0 flex-col gap-4">
        {gone && dirty && <p role="alert">{t('page.templates.draftGone')}</p>}
        {changed && (
          <div role="alert" className="flex min-w-0 flex-col gap-2">
            <p>{t('page.templates.draftChanged')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={take}>{t('page.templates.takeStored')}</Button>
              <Button onClick={() => setBase(baseOf(draft))}>{t('page.templates.keepMine')}</Button>
            </div>
          </div>
        )}
        <div data-keeps className="contents">
          {extra && <p role="alert">{t('page.templates.extra')}</p>}
          <Steps steps={steps} onChange={setSteps} />
          {before && (
            <Switch
              label={t('page.templates.correct', { version: before.version })}
              checked={corrects}
              onCheckedChange={setCorrects}
            />
          )}
          <div>
            <Button
              loading={save.busy}
              disabled={changed || (draft ? written === kept && !extra : steps.length === 0)}
              onClick={() => {
                let stored: Version | undefined;
                save.run(
                  async () => {
                    stored = draft
                      ? await api<Version>('PATCH', at, {
                          body: { ...body, revision: base.revision },
                        })
                      : await api<Version>('POST', templateRoute(id, 'versions'), { body });
                  },
                  () => {
                    setTried(undefined);
                    setBase({ from: true, revision: stored?.revision, written });
                  },
                );
              }}
            >
              {t('page.templates.save')}
            </Button>
          </div>
        </div>
        <Refusal change={save} />
        {draft && (
          <>
            <Field
              label={t('page.templates.trySpace')}
              help={t('page.templates.trySpaceHelp')}
              wide
            >
              <Input value={space} onChange={(e) => setSpace(e.target.value)} />
            </Field>
            <div>
              <Button
                loading={trial.busy}
                disabled={!saved || !space.trim()}
                onClick={() => {
                  setTried(undefined);
                  const of = draft.revision;
                  trial.run(async () => {
                    const answer = await api<{ changes?: Change[] }>('POST', `${at}/try`, {
                      body: { space: space.trim() },
                    });
                    setTried({ changes: answer.changes ?? [], of });
                  });
                }}
              >
                {t('page.templates.try')}
              </Button>
            </div>
            <Refusal change={trial} />
            {shown && (
              <div role="status" className="flex min-w-0 flex-col gap-1">
                <p>{t('page.templates.wouldChange', { count: shown.changes.length })}</p>
                <ul>
                  {shown.changes.map((one, i) => (
                    <li key={i} className="wrap-anywhere">
                      {t('page.templates.line', {
                        what: one.op,
                        where: one.from
                          ? t('page.templates.moved', { from: one.from, to: one.path })
                          : one.path,
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p>{t('page.templates.publishText', { spaces: count })}</p>
            {waiting && !replaces && <p>{t('page.templates.oneWaiting')}</p>}
            {unnamed ? (
              <p className="text-text-muted">{t('page.templates.noRevision')}</p>
            ) : (
              !fresh && <p className="text-text-muted">{t('page.templates.tryFirst')}</p>
            )}
            <div>
              <Button
                variant="primary"
                loading={publish.busy}
                disabled={!fresh || (waiting !== undefined && !replaces) || spaces.isLoading}
                onClick={() => setAsking(true)}
              >
                {t('page.templates.publish')}
              </Button>
            </div>
          </>
        )}
        <Refusal change={publish} />
      </div>
      {asking && fresh && (
        <Dialog
          open
          onOpenChange={setAsking}
          title={t('page.templates.askTitle', { version: draft?.version })}
          description={t('page.templates.publishText', { spaces: count })}
          labels={{ close: t('common.cancel') }}
          footer={
            <>
              <Button data-cancel onClick={() => setAsking(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setAsking(false);
                  publish.run(
                    () => api('POST', `${at}/publish`, { body: { revision: draft?.revision } }),
                    onPublished,
                  );
                }}
              >
                {t('page.templates.publishNow')}
              </Button>
            </>
          }
        >
          {replaces && <p>{t('page.templates.takesPlace', { version: waiting.version })}</p>}
        </Dialog>
      )}
    </Card>
  );
}
