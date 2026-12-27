// A change that is not saved yet: what was stored, what the member made of it, the bar "Not saved",
// the review before the write, undo after it, and the question before the page is left.
import { Button, Dialog, toast, UnsavedBar } from '@iraven/odin-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { api, ApiError } from '../api/client';
import { watchUnsaved } from './held';
import type { components } from '../api/generated/odin';
import { useMember } from '../auth/useMember';
import { i18n } from '../i18n';
import { clock } from './stamp';
import { useNameOf } from './useNameOf';
import { writeFailed } from './write-failed';

export interface Stored<T> {
  version: number;
  value: T;
}

export interface Draft<T> {
  value: T;
  set: (next: T) => void;
  stored: Stored<T>;
  dirty: boolean;
  /** Somebody else saved since this change was begun. */
  conflict: boolean;
  discard: () => void;
  /** Changes when a field that holds its own text has to be made anew. */
  key: string;
  /** Read by the guard of the page, also in the turn in which the change went. */
  unsaved: RefObject<boolean>;
}

const sorted = (_: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    : value;
const same = (a: unknown, b: unknown) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);

/**
 * The form of one object. Without a change it follows what is stored. With one it keeps the version
 * it began from, so that a later save by somebody else is seen.
 */
export function useDraft<T>(stored: Stored<T>, prefill?: Partial<T>): Draft<T> {
  const [edit, setEdit] = useState<{ value: T; base: Stored<T> } | null>(() => {
    const value = { ...stored.value, ...prefill };
    return prefill && !same(value, stored.value) ? { value, base: stored } : null;
  });
  const [round, setRound] = useState(0);
  const unsaved = useRef(edit !== null);
  return {
    value: edit ? edit.value : stored.value,
    set: (next) => {
      const base = edit?.base ?? stored;
      const changed = !same(next, base.value);
      unsaved.current = changed;
      setEdit(changed ? { value: next, base } : null);
    },
    stored,
    dirty: edit !== null,
    conflict: edit !== null && edit.base.version !== stored.version,
    discard: () => {
      unsaved.current = false;
      setEdit(null);
      setRound((was) => was + 1);
    },
    key: `${round}-${edit?.base.version ?? stored.version}`,
    unsaved,
  };
}

/** One thing of the object in words, as the review shows it. */
export interface Line {
  id: string;
  label: string;
  text: string;
}

interface LeaveGuardProps {
  unsaved: RefObject<boolean>;
  onLeave: () => void;
  /** The page has places of its own at one address, and the change is lost between them too. */
  within?: boolean;
  /** What is lost, where it is not a setting of the gateway. */
  text?: string;
}

/** Asks once before a page with an unsaved change is left: by a link, back, a menu or the tab. */
export function LeaveGuard({ unsaved, onLeave, within = false, text }: LeaveGuardProps) {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      unsaved.current && (within || currentLocation.pathname !== nextLocation.pathname),
  );
  useEffect(() => {
    const closing = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', closing);
    const unwatch = watchUnsaved(unsaved);
    return () => {
      unwatch();
      window.removeEventListener('beforeunload', closing);
    };
  }, [unsaved]);
  if (blocker.state !== 'blocked') return null;
  return (
    <Dialog
      open
      onOpenChange={() => blocker.reset()}
      title={t('change.leaveTitle')}
      description={text ?? t('change.leaveText')}
      labels={{ close: t('common.cancelClose') }}
      footer={
        <>
          <Button onClick={() => blocker.reset()}>{t('change.stay')}</Button>
          <Button
            variant="danger"
            onClick={() => {
              onLeave();
              blocker.proceed();
            }}
          >
            {t('change.leave')}
          </Button>
        </>
      }
    />
  );
}

/** Who saved the object last and when, from the record of events, where it can be read. */
function useSavedBy(id: string | undefined, wanted: boolean) {
  const { t } = useTranslation();
  const me = useMember();
  const events = useQuery({
    queryKey: ['odin', 'events', { id }],
    queryFn: ({ signal }) =>
      api<components['schemas']['EventPage']>('GET', '/odin/v1/events', {
        query: { id, limit: 1 },
        signal,
      }),
    enabled: wanted && !!id && me.can('odin.events.read'),
  });
  const last = events.data?.events[0];
  const by = last?.actor?.id;
  const nameOf = useNameOf([by]);
  if (!last || !by) return t('change.savedBySomebody');
  return t('change.savedBy', { who: nameOf.said(by), time: clock(last.at) });
}

export interface ChangesProps<T> {
  draft: Draft<T>;
  /** The object is made by this save: it has no before, and no undo. */
  isNew?: boolean;
  /** The id of the object, to say who saved it meanwhile. */
  objectId?: string | undefined;
  describe: (value: T) => Line[];
  /** What the button of the review says: the result. */
  action: (before: T, after: T) => string;
  /** False: something is missing, and the form says what. */
  ready?: () => boolean;
  /** Writes `value` in place of `from`, on the version it was read with. */
  write: (value: T, version: number, from: T) => Promise<{ version?: number; id?: string }>;
  /** Reads what is stored again. */
  refresh: () => Promise<unknown>;
  onSaved?: (answer: { id?: string }) => void;
  onError?: (error: unknown) => void;
}

const conflicted = (error: unknown) =>
  error instanceof ApiError && error.code === 'version_conflict';

export function Changes<T>(props: ChangesProps<T>) {
  const { draft, isNew, objectId, describe, action, write, refresh } = props;
  const { t } = useTranslation();
  const client = useQueryClient();
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  // State is too late against two presses in one turn.
  const pressed = useRef(false);
  // The service refused the version, also when reading again shows no newer one.
  const [refused, setRefused] = useState(false);
  const conflict = draft.dirty && (draft.conflict || refused) && !busy;
  const who = useSavedBy(objectId, conflict);

  const one = async (work: () => Promise<void>) => {
    if (pressed.current) return;
    pressed.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      pressed.current = false;
      setBusy(false);
    }
  };

  const before = describe(draft.stored.value);
  const after = describe(draft.value);
  const ids = [...new Set([...after, ...before].map((line) => line.id))];
  const rows = ids.flatMap((id) => {
    const was = before.find((line) => line.id === id);
    const will = after.find((line) => line.id === id);
    if (!isNew && was?.text === will?.text) return [];
    return [
      {
        id,
        label: (will ?? was)!.label,
        was: was?.text ?? t('common.none'),
        will: will?.text ?? t('common.none'),
      },
    ];
  });
  const list = (
    <dl className="flex min-w-0 flex-col gap-3 text-body">
      {rows.map((row) => (
        <div key={row.id} className="min-w-0">
          <dt className="font-semibold">{row.label}</dt>
          {!isNew && (
            <dd className="text-text-muted wrap-anywhere">
              {t(conflict ? 'change.theirs' : 'change.before')} <bdi>{row.was}</bdi>
            </dd>
          )}
          <dd className="wrap-anywhere">
            {!isNew && <>{t(conflict ? 'change.yours' : 'change.after')} </>}
            <bdi>{row.will}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
  const result = action(draft.stored.value, draft.value);

  const review = () =>
    one(async () => {
      if (props.ready && !props.ready()) return;
      props.onError?.(undefined);
      // Read again, so that the review shows what is stored now.
      await refresh();
      setReviewing(true);
    });

  const save = () =>
    one(async () => {
      const from = draft.stored.value;
      const value = draft.value;
      let answer: { version?: number; id?: string };
      try {
        answer = await write(value, draft.stored.version, from);
      } catch (failed) {
        setReviewing(false);
        await refresh();
        // A conflict is said by the bar, with both versions.
        if (conflicted(failed)) setRefused(true);
        else props.onError?.(failed);
        return;
      }
      await refresh();
      draft.discard();
      setRefused(false);
      setReviewing(false);
      const key = `saved-${objectId ?? answer.id ?? 'new'}`;
      const version = answer.version;
      const undo = async () => {
        try {
          await write(from, version!, value);
          toast({ id: `${key}-undo`, title: i18n.t('change.undone'), tone: 'success' });
        } catch (failed) {
          if (!conflicted(failed)) writeFailed(failed);
          else toast({ id: `${key}-undo`, title: i18n.t('change.notUndone'), tone: 'warning' });
        }
        await client.invalidateQueries({ queryKey: ['huginn'] });
      };
      toast({
        id: key,
        title: t('change.saved'),
        tone: 'success',
        ...(!isNew &&
          version !== undefined && {
            action: { label: t('change.undo'), onClick: () => void undo() },
          }),
      });
      props.onSaved?.(answer);
    });

  return (
    <>
      <UnsavedBar
        show={draft.dirty}
        busy={busy}
        onDiscard={() => {
          draft.discard();
          setRefused(false);
          props.onError?.(undefined);
        }}
        onReview={() => void review()}
        labels={{
          title: t('change.notSaved'),
          note: t(isNew ? 'change.notSavedNew' : 'change.notSavedNote'),
          discard: t('change.discard'),
          review: t('change.review'),
        }}
      >
        {conflict && (
          <div
            role="alert"
            tabIndex={0}
            className="flex max-h-(--height-list) flex-col gap-2 overflow-y-auto"
          >
            <p className="font-medium text-warning">{who}</p>
            {list}
          </div>
        )}
      </UnsavedBar>
      {reviewing && draft.dirty && (
        <Dialog
          open
          onOpenChange={() => !busy && setReviewing(false)}
          title={t('change.reviewTitle')}
          {...(conflict && { description: who })}
          labels={{ close: t('common.cancelClose') }}
          footer={
            <>
              <Button onClick={() => setReviewing(false)} disabled={busy}>
                {t('change.keepEditing')}
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void save()}>
                {conflict ? t('change.replace', { action: result }) : result}
              </Button>
            </>
          }
        >
          {list}
          <p className="text-small text-text-muted">
            {t(isNew ? 'change.noUndo' : 'change.canUndo')}
          </p>
        </Dialog>
      )}
      <LeaveGuard unsaved={draft.unsaved} onLeave={draft.discard} />
    </>
  );
}
