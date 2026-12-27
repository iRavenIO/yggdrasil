import { locale } from '../../locale';
// A described call, and what the gateway would do with it. The body may be
// a real question of somebody. It stays in the memory of this page and goes into the request at a press,
// nowhere else, and it is gone when the page is left.
import {
  Button,
  Card,
  Combobox,
  Field,
  Input,
  KeyValueInput,
  PageHeader,
  Select,
  Textarea,
} from '@iraven/odin-ui';
import type { KeyValue } from '@iraven/odin-ui';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { detail, shown } from '../../api/errors';
import { useUserKeys } from '../../api/hooks/accounts';
import { useKeys, useRest } from '../../api/hooks/heimdall';
import { tryCall, useDrivers, useNames } from '../../api/hooks/huginn';
import type { TriedCall } from '../../api/hooks/huginn';
import { Caution } from '../access/common';
import { ownPress } from '../start/press';
import { retryAt } from './pastCalls';
import { PersonField } from './PersonField';
import type { Person } from './PersonField';
import { Evidence, Says } from './TriedCall';
import {
  doors,
  fresh,
  isExpired,
  isJson,
  kinds,
  knownOf,
  LARGEST,
  modelOf,
  size,
  textOf,
  withModel,
} from './wholeCall';
import type { Described, Door, Kind, Known } from './wholeCall';

interface Form extends Omit<Described, 'user'> {
  user: Person;
}
const empty: Form = {
  door: 'openai_chat',
  driver: '',
  path: '',
  body: fresh('openai_chat'),
  tags: [],
  kind: 'user',
  user: { text: '', id: '' },
  key: undefined,
};

type Problem = 'body' | 'user' | 'driver' | 'path';
/** What is missing or wrong, as the words that say it at the field. */
function problems(form: Form): Partial<Record<Problem, string>> {
  const { door, driver, path, body, kind, user } = form;
  const call = { ...form, user: user.id };
  return {
    ...(!body.trim()
      ? { body: 'needBody' }
      : !isJson(body)
        ? { body: 'notJson' }
        : size(textOf(call)) > LARGEST && { body: 'tooLarge' }),
    // A key can do without a user, but a name that leads to nobody is no user either.
    ...(!user.id && (kind !== 'key' || user.text.trim()) && { user: 'needUser' }),
    ...(door === 'native' && !driver && { driver: 'needDriver' }),
    ...(door === 'native' && !path.trim() && { path: 'needPath' }),
  };
}

export default function TryCall({ title }: { title: string }) {
  const { t } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.tryCall.${key}`, values ?? {});
  const about = useId();
  const [form, setForm] = useState(empty);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<{
    answer: TriedCall;
    known: Known;
    of: string;
    at: string;
    press: number;
  }>();
  const [failed, setFailed] = useState<{ error: unknown; of: string; at: number }>();
  /** The form that lacked something when the button was pressed, and a count of presses. */
  const [lacking, setLacking] = useState({ of: '', press: 0 });
  // State is too late against two presses in one turn. It also stops the try when the page is left.
  const running = useRef<AbortController>(undefined);
  const presses = useRef(0);
  useEffect(() => () => running.current?.abort(), []);
  // A result belongs to exactly what was sent.
  const now = useMemo(() => textOf({ ...form, user: form.user.id }), [form]);
  const wrong = lacking.of === now ? problems(form) : {};
  const say = (problem: Problem) => (wrong[problem] ? w(wrong[problem]) : undefined);

  const send = async () => {
    if (running.current) return;
    presses.current += 1;
    const press = presses.current;
    setDone(undefined);
    setFailed(undefined);
    if (Object.keys(problems(form)).length > 0) {
      setLacking({ of: now, press });
      return;
    }
    setLacking({ of: '', press });
    const mine = new AbortController();
    running.current = mine;
    setWorking(true);
    try {
      const answer = await tryCall(now, mine.signal);
      const at = Date.now();
      setDone({ answer, known: knownOf(form, at), of: now, at: new Date(at).toISOString(), press });
    } catch (error) {
      if (!mine.signal.aborted) setFailed({ error, of: now, at: Date.now() });
    } finally {
      running.current = undefined;
      setWorking(false);
    }
  };

  // What was wrong with one call is not said of another. What holds for the moment stays.
  const refused = failed && (failed.of === now || !ofInput(failed.error)) ? failed : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title={title}
        description={w('text')}
        actions={
          <Button
            variant="primary"
            aria-describedby={about}
            loading={working}
            labels={{ loading: t('common.loading') }}
            {...ownPress(() => void send())}
          >
            {w('try')}
          </Button>
        }
      />
      {lacking.of === now && (
        // Each press makes it new, or the second one would not be read out.
        <p key={lacking.press} role="alert" className="text-body text-danger">
          {w('missing')}
        </p>
      )}
      {refused && <Refused error={refused.error} at={refused.at} />}
      <div className="grid min-w-0 grid-cols-1 gap-4 wide:grid-cols-2">
        <CallForm form={form} onChange={setForm} say={say} />
        <CallerForm form={form} onChange={setForm} say={say} />
      </div>
      <Card title={w('result')}>
        {/* Not in the live region: that is read out as a whole, and the result is not a new one. */}
        {done && done.of !== now && <Caution>{w('old')}</Caution>}
        {/* It stands here before there is something to say, or it would not be read out. */}
        <div role="status" aria-label={w('result')} className="flex min-w-0 flex-col gap-1">
          {working && <p>{w('trying')}</p>}
          {done && <Says key={done.press} answer={done.answer} known={done.known} />}
        </div>
        {!done && !working && <p className="text-text-muted">{w('nothingYet')}</p>}
        <details className="text-body text-text-muted">
          <summary className="w-fit cursor-pointer font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            {w('whatItDoes')}
          </summary>
          <div className="flex max-w-(--width-read) flex-col gap-2 pt-2">
            <p id={about}>{w('about')}</p>
            <p>{w('leftOut')}</p>
          </div>
        </details>
        {done && <Evidence key={done.press} answer={done.answer} known={done.known} at={done.at} />}
      </Card>
    </div>
  );
}

interface PartProps {
  form: Form;
  onChange: (next: Form) => void;
  say: (problem: Problem) => string | undefined;
}

function CallForm({ form, onChange, say }: PartProps) {
  const { t } = useTranslation();
  const w = (key: string) => t(`page.tryCall.${key}`);
  const names = useNames();
  const drivers = useDrivers();
  const [notWritten, setNotWritten] = useState<string>();
  const asked = useMemo(() => modelOf(form.body), [form.body]);
  const offered = (names.data ?? [])
    .filter((one) => one.enabled)
    .map((one) => ({ value: one.name, label: one.name }));

  const pick = (name: string) => {
    const body = withModel(form.body.trim() ? form.body : fresh(form.door), name);
    setNotWritten(body === undefined ? form.body : undefined);
    if (body !== undefined) onChange({ ...form, body });
  };
  const enter = (door: Door) => {
    // A body that nobody typed in is changed for one of the new door.
    const untouched = form.body === fresh(form.door, asked);
    onChange({ ...form, door, ...(untouched && { body: fresh(door, asked) }) });
  };

  return (
    <Card title={w('call')}>
      <Field
        label={w('name')}
        help={w('nameHelp')}
        error={notWritten === form.body ? w('nameNotWritten') : undefined}
      >
        <Combobox
          options={offered}
          value={asked}
          onValueChange={pick}
          loading={names.isLoading}
          labels={{
            placeholder: w('chooseName'),
            options: w('names'),
            empty: w('noNames'),
            loading: t('common.loading'),
          }}
        />
      </Field>
      <Field label={w('door')}>
        <Select
          value={form.door}
          onValueChange={(next) => enter(doors.find((one) => one === next) ?? 'openai_chat')}
          options={doors.map((value) => ({ value, label: t(`page.models.door.${value}`) }))}
        />
      </Field>
      {form.door === 'native' && (
        <>
          <Field label={w('driver')} error={say('driver')}>
            <Select
              value={form.driver}
              onValueChange={(driver) => onChange({ ...form, driver })}
              labels={{ placeholder: w('chooseDriver') }}
              options={(drivers.data ?? []).map(({ name }) => ({ value: name, label: name }))}
            />
          </Field>
          <Field label={w('path')} error={say('path')}>
            <Input
              value={form.path}
              autoComplete="off"
              onChange={(event) => onChange({ ...form, path: event.target.value })}
            />
          </Field>
        </>
      )}
      <Field label={w('body')} help={w('bodyHelp')} error={say('body')}>
        {/* The browser would keep a field for a later visit, and may send it to check its spelling. */}
        <Textarea
          rows={10}
          dir="ltr"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="font-mono text-code"
          value={form.body}
          onChange={(event) => onChange({ ...form, body: event.target.value })}
        />
      </Field>
    </Card>
  );
}

function CallerForm({ form, onChange, say }: PartProps) {
  const { t } = useTranslation();
  const w = (key: string) => t(`page.tryCall.${key}`);
  const { kind, user, key, tags } = form;
  return (
    <Card title={w('who')}>
      <Field label={w('kindOf')}>
        <Select
          value={kind}
          onValueChange={(next) =>
            onChange({
              ...form,
              kind: kinds.find((one) => one === next) ?? ('user' satisfies Kind),
              key: undefined,
            })
          }
          options={kinds.map((value) => ({ value, label: w(`kind_${value}`) }))}
        />
      </Field>
      <PersonField
        label={w(kind === 'key' ? 'userNamed' : 'user')}
        value={user}
        error={say('user')}
        onChange={(next) =>
          onChange({
            ...form,
            user: next,
            // A user's own key goes with the user.
            ...(kind === 'user_key' && next.id !== user.id && { key: undefined }),
          })
        }
      />
      {kind === 'app' && <p className="text-small text-text-muted">{w('taken_app')}</p>}
      {kind === 'key' && (
        <InstallationKey
          kind="key"
          chosen={key}
          onChange={(next) => onChange({ ...form, key: next })}
        />
      )}
      {kind === 'user_key' && user.id && (
        <OwnKey
          key={user.id}
          kind="user_key"
          user={user.id}
          chosen={key}
          onChange={(next) => onChange({ ...form, key: next })}
        />
      )}
      <Tags value={tags} onChange={(next) => onChange({ ...form, tags: next })} />
    </Card>
  );
}

type Chosen = Described['key'];
interface KeyProps {
  kind: 'user_key' | 'key';
  chosen: Chosen;
  onChange: (next: Chosen) => void;
}
/** The value of "a new key" in the list. An id of a key is never this. */
const NEW = '-';

/** A key as Heimdall lists it, of the installation or of a user. */
interface Listed {
  id?: string;
  name?: string;
  scopes?: string[] | null;
  expires_at?: string | null;
  revoked_at?: string | null;
}

function KeyChoice({
  kind,
  chosen,
  onChange,
  keys,
  loading,
  failed,
}: KeyProps & { keys: Listed[]; loading: boolean; failed: boolean }) {
  const { t } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.tryCall.${key}`, values ?? {});
  const [now] = useState(Date.now);
  const offered = keys.flatMap(({ id, name, scopes, expires_at: expires, revoked_at: revoked }) =>
    id && !revoked
      ? [{ id, name: name || id, scopes: scopes ?? undefined, expires: expires ?? undefined }]
      : [],
  );
  const rights = chosen?.scopes;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Field label={w('key')} help={failed ? w('keysFailed') : undefined}>
        <Combobox
          value={chosen?.id ?? NEW}
          onValueChange={(id) => {
            const one = offered.find((key) => key.id === id);
            onChange(
              one && {
                id: one.id,
                ...(one.scopes && { scopes: one.scopes }),
                ...(one.expires && { expires: one.expires }),
              },
            );
          }}
          loading={loading}
          options={[
            { value: NEW, label: w('newKey') },
            ...offered.map((one) => ({
              value: one.id,
              label: isExpired(one.expires, now) ? w('keyExpired', { name: one.name }) : one.name,
            })),
          ]}
          labels={{ options: w('keys'), empty: w('noKeys'), loading: t('common.loading') }}
        />
      </Field>
      <p className="text-small text-text-muted wrap-anywhere">
        {!rights ? (
          w(`taken_${kind}`)
        ) : rights.length === 0 ? (
          w('noRights')
        ) : (
          <>
            {w('rights')} <bdi>{rights.join(', ')}</bdi>
          </>
        )}
      </p>
    </div>
  );
}

function InstallationKey(props: KeyProps) {
  const list = useKeys('installation');
  useRest(list, true);
  const keys = (list.data?.pages ?? []).flatMap((page) => page.keys ?? []);
  return <KeyChoice {...props} keys={keys} loading={list.isLoading} failed={list.isError} />;
}

function OwnKey({ user, ...props }: KeyProps & { user: string }) {
  const list = useUserKeys(user);
  const keys = list.data?.keys ?? [];
  return <KeyChoice {...props} keys={keys} loading={list.isLoading} failed={list.isError} />;
}

function Tags({ value, onChange }: { value: KeyValue[]; onChange: (next: KeyValue[]) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <KeyValueInput
        label={t('page.tryCall.tags')}
        value={value}
        onValueChange={onChange}
        labels={{
          key: t('page.rules.pairName'),
          value: t('page.rules.pairValue'),
          add: t('page.rules.pairAdd'),
          remove: t('common.controls.remove'),
          duplicate: t('common.controls.duplicate'),
          empty: t('common.none'),
        }}
      />
      <p className="text-small text-text-muted">{t('page.tryCall.tagsHelp')}</p>
    </div>
  );
}

/** The refusals that are about what was sent, and not about the moment. */
const ofInput = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === 413 || error.code === 'invalid_request' || error.code === 'not_found');

/** Why there is no result, in words of the try, with the code and the request id. */
function Refused({ error, at }: { error: unknown; at: number }) {
  const { t, i18n } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.tryCall.error.${key}`, values ?? {});
  const { code, message, requestId } = shown(i18n, error);
  const words = () => {
    if (!(error instanceof ApiError)) return w('other', { message });
    // Also of a proxy before the server, which answers in words of its own.
    if (error.status === 413) return w('large');
    const { details } = error;
    const field = detail(details, 'field');
    switch (code) {
      case 'forbidden':
      case 'not_found':
        return w(code);
      case 'invalid_request':
        if (typeof details === 'object' && details !== null && 'max_bytes' in details)
          return w('large');
        if (field === 'tags') return w('tags');
        return field ? w('field', { field }) : w('unread');
      case 'rate_limited': {
        const again = retryAt(error, at);
        // One second is what the server says when too many run at once; it can also be the end of a minute.
        const minute = again !== undefined && again.getTime() - at > 2000;
        const time = new Intl.DateTimeFormat(locale(), { timeStyle: 'medium' });
        return minute ? w('minute', { time: time.format(again) }) : w('limited');
      }
      case 'queue_unavailable':
        return w('queue');
      case 'cache_unavailable':
        return w('cache');
      case 'meter_unavailable':
        return w('catalogue');
      case 'store_unavailable':
        return w('store', { store: detail(details, 'store') });
      default:
        return w('other', { message });
    }
  };
  return (
    <p role="alert" className="text-danger wrap-anywhere">
      {t(requestId ? 'common.failedText' : 'common.failedTextNoId', {
        message: words(),
        code,
        requestId,
      })}
    </p>
  );
}
