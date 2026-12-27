// The text of a note or of a text file, and the editor of a note. A save says which version it was
// written from, so a version that nobody here has seen is never written over by it.
import { Banner, Button, CodeEditor, Section, Tabs } from '@iraven/odin-ui';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import { pathRoute, readFile, readRefs } from '../../api/hooks/muninn';
import type { SpaceFile } from '../../api/hooks/muninn';
import { LeaveGuard } from '../../shell/editing';
import { useAct } from '../access/useAct';
import { keyOf, useLook, useSpaceShelf } from './look';
import { bytes, plain } from './names';
import type { Written } from './NewNote';
import { Preview } from './Preview';
import { ReadAt } from './ReadAt';
import { lineEnds, mostText, readText } from './text';
import type { Read } from './text';
import { codeOf, count, Refused } from './why';

export interface NoteProps {
  space: string;
  file: SpaceFile;
  edits: boolean;
  onSaved: (words: string, file: SpaceFile | undefined) => void;
  onAgain: () => void;
  /** Told whether the editor is open, so that nothing else changes the file under it. */
  onEditing: (open: boolean) => void;
}

/** Why a note is shown and not edited, as the word of the page. */
type Bar = 'notText' | 'ends' | 'stated';

/**
 * References that an application stated beside the text are not in it, and a save from here cannot
 * send them again: the server would drop them.
 */
const stated = async (space: string, file: string, signal?: AbortSignal) =>
  (await readRefs(space, file, signal)).refs.some((one) => one.how === 'stated');

export function Note({ space, file, edits, onSaved, onAgain, onEditing }: NoteProps) {
  const { t, i18n } = useTranslation();
  const { texts } = useSpaceShelf();
  const look = texts.of(keyOf(file));
  const opening = useLook<{ read: Read; bar?: Bar }>();
  const [editing, setEditing] = useState<{ text: string; ends: string }>();
  const size = (n: number) => bytes(n, i18n.language);
  const read = look.value;
  const open = editing !== undefined;
  useEffect(() => {
    if (!open) return;
    onEditing(true);
    return () => onEditing(false);
  }, [open, onEditing]);

  const edit = async () => {
    const opened = await opening.run(async (signal) => {
      const now = look.value ?? (await readText(space, file, signal));
      const { text } = now;
      if (text === undefined || !now.whole) return { read: now, bar: 'notText' };
      if (!lineEnds(text)) return { read: now, bar: 'ends' };
      if (await stated(space, file.id, signal)) return { read: now, bar: 'stated' };
      return { read: now };
    });
    if (!opened || opened.bar || opened.read.text === undefined) return;
    const { text } = opened.read;
    setEditing({ text: text.replaceAll('\r\n', '\n'), ends: lineEnds(text) ?? '\n' });
  };

  if (editing) {
    return (
      <Editor
        space={space}
        file={file}
        start={editing.text}
        ends={editing.ends}
        onSaved={onSaved}
        onAgain={onAgain}
        onEnd={() => {
          setEditing(undefined);
          opening.clear();
        }}
      />
    );
  }
  const bar = opening.value?.bar;
  const tooLong = file.size > mostText;
  return (
    <Section
      level={3}
      title={t('page.data.text.title')}
      actions={
        <>
          <Button
            loading={look.busy}
            onClick={() => void texts.run(keyOf(file), (signal) => readText(space, file, signal))}
          >
            {t('page.data.text.show')}
          </Button>
          {edits && !tooLong && (
            <Button loading={opening.busy} onClick={() => void edit()}>
              {t('page.data.text.edit')}
            </Button>
          )}
        </>
      }
    >
      {edits && tooLong && (
        <p className="text-body text-text-muted">
          {t('page.data.text.tooLong', { size: size(mostText) })}
        </p>
      )}
      {bar && <Banner tone="warning" title={t(`page.data.text.bar.${bar}`)} />}
      <Refused error={opening.error} />
      <Refused error={look.error} />
      <ReadAt at={look.at} />
      {read && <Shown read={read} file={file} size={size} />}
    </Section>
  );
}

interface ShownProps {
  read: Read;
  file: SpaceFile;
  size: (n: number) => string;
}

function Shown({ read, file, size }: ShownProps) {
  const { t } = useTranslation();
  const { text, version, whole } = read;
  if (text === undefined) return <p role="status">{t('page.data.text.notText')}</p>;
  if (text === '') return <p role="status">{t('page.data.text.empty')}</p>;
  const written = (
    <CodeEditor
      label={t('page.data.text.asWritten')}
      language={file.kind === 'note' ? 'markdown' : 'text'}
      readOnly
      value={plain(text, true).replace(/\r\n?/g, '\n')}
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p role="status" className="text-body text-text-muted">
        {whole
          ? t('page.data.text.whole', { version, size: size(file.size) })
          : t('page.data.text.part', { version, part: size(mostText), size: size(file.size) })}
      </p>
      {file.kind === 'note' ? (
        <Tabs
          labels={{ list: t('page.data.text.ways') }}
          tabs={[
            { id: 'written', label: t('page.data.text.source'), content: written },
            {
              id: 'preview',
              label: t('page.data.text.preview'),
              content: <Preview text={text} />,
            },
          ]}
        />
      ) : (
        written
      )}
    </div>
  );
}

interface EditorProps extends Omit<NoteProps, 'edits' | 'onEditing'> {
  start: string;
  /** The end of a line in this file, put back by a save. */
  ends: string;
  onEnd: () => void;
}

/** What stands in the way of a save: a newer version, or no file at the path any more. */
type Clash = { version: number; theirs: Read } | 'gone';

function Editor({ space, file, start, ends, ...rest }: EditorProps) {
  const { onSaved, onAgain, onEnd } = rest;
  const { t } = useTranslation();
  const [text, setText] = useState(start);
  const [previewed, setPreviewed] = useState(false);
  const shownText = useDeferredValue(text);
  const [clash, setClash] = useState<Clash>();
  const [barred, setBarred] = useState(false);
  const unsaved = useRef(false);
  const sent = useRef({ of: '', key: '' });
  const { act, busy, error } = useAct();
  const dirty = text !== start;
  const odd = plain(text, true) !== text;

  const save = (base: number) =>
    void act(async () => {
      setBarred(false);
      if (base !== file.version && (await stated(space, file.id))) return setBarred(true);
      const body = ends === '\n' ? text : text.replaceAll('\n', ends);
      // The same text on the same version is the same save, also after an answer that was lost.
      const of = `${base} ${body}`;
      if (sent.current.of !== of) sent.current = { of, key: crypto.randomUUID() };
      let written: Written;
      try {
        written = await api<Written>('PUT', pathRoute(space, file.path), {
          raw: { text: body, type: file.media_type },
          headers: { 'odin-base': String(base) },
          idempotencyKey: sent.current.key,
        });
      } catch (failed) {
        if (codeOf(failed) !== 'version_conflict') throw failed;
        const version = count(failed, 'version') ?? 0;
        const other = failed instanceof ApiError ? detail(failed.details, 'file') : '';
        // Another file stands at the path now, or none, or this one lies in the trash.
        if (version <= base || (other && other !== file.id)) return setClash('gone');
        const theirs = await readText(space, { id: file.id, version });
        return setClash({ version, theirs });
      }
      unsaved.current = false;
      const next = written.file ?? (await readFile(space, file, false).catch(() => undefined));
      onSaved(t('page.data.edit.saved', { version: base + 1 }), next);
    });

  const base = typeof clash === 'object' ? clash.version : file.version;
  const taken = typeof clash === 'object' ? clash : undefined;
  return (
    <Section
      level={3}
      title={t('page.data.edit.title')}
      description={t('page.data.edit.description')}
    >
      {taken && (
        <Banner tone="warning" title={t('page.data.edit.clash', { version: taken.version })}>
          {t('page.data.edit.clashText')}
        </Banner>
      )}
      {clash === 'gone' && <Banner tone="warning" title={t('page.data.edit.gone')} />}
      {barred && <Banner tone="warning" title={t('page.data.text.bar.stated')} />}
      <div data-keeps className="contents">
        <div className={taken ? 'grid min-w-0 gap-4 lg:grid-cols-2' : 'min-w-0'}>
          <CodeEditor
            label={t('page.data.edit.text')}
            language="markdown"
            value={text}
            onValueChange={(next) => {
              setText(next);
              unsaved.current = next !== start;
            }}
            labels={{ leave: t('page.data.edit.leaveKeys') }}
          />
          {taken &&
            (taken.theirs.text === undefined ? (
              <p>{t('page.data.text.notText')}</p>
            ) : (
              <CodeEditor
                key={taken.version}
                label={t(
                  taken.theirs.whole ? 'page.data.edit.theirs' : 'page.data.edit.theirsPart',
                  {
                    version: taken.version,
                  },
                )}
                language="markdown"
                readOnly
                value={plain(taken.theirs.text, true).replace(/\r\n?/g, '\n')}
              />
            ))}
        </div>
        {odd && <p className="text-body text-warning">{t('page.data.edit.odd')}</p>}
        <Refused error={error} />
        <div className="flex flex-wrap gap-2">
          {clash !== 'gone' && (
            <Button
              variant="primary"
              loading={busy}
              disabled={!dirty && !taken}
              onClick={() => save(base)}
            >
              {t(taken ? 'page.data.edit.replace' : 'page.data.edit.save', { version: base + 1 })}
            </Button>
          )}
          {taken && (
            <Button
              disabled={busy}
              onClick={() => {
                unsaved.current = false;
                onAgain();
              }}
            >
              {t('page.data.edit.take', { version: taken.version })}
            </Button>
          )}
          {!taken && (
            <Button
              disabled={busy}
              onClick={() => {
                unsaved.current = false;
                if (clash) onAgain();
                else onEnd();
              }}
            >
              {t(dirty ? 'page.data.edit.drop' : 'page.data.edit.end')}
            </Button>
          )}
          <Button
            variant="quiet"
            aria-expanded={previewed}
            onClick={() => setPreviewed(!previewed)}
          >
            {t('page.data.text.preview')}
          </Button>
        </div>
      </div>
      {previewed && <Preview text={shownText} />}
      <LeaveGuard
        within
        unsaved={unsaved}
        text={t('page.data.edit.leaveText')}
        onLeave={() => {
          unsaved.current = false;
        }}
      />
    </Section>
  );
}
