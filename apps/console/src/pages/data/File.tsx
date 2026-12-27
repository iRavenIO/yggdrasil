// One file: what the list said about it, and its text, its tables and its versions, each only when it
// is asked for. In a shared space it can be changed too, always on the version that is shown.
import { Banner, Button, Card, DataTable, Section } from '@iraven/odin-ui';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { readFile, readVersions, spaceRoute } from '../../api/hooks/muninn';
import type { SpaceFile } from '../../api/hooks/muninn';
import { useNameOf } from '../../shell/useNameOf';
import { useAct } from '../access/useAct';
import { Moment, moment, titled } from '../platform/Moment';
import { Download } from './Download';
import { Ending } from './Ending';
import { useKindName } from './Files';
import { keyOf, useSpaceShelf } from './look';
import { bytes, named, plain } from './names';
import type { Written } from './NewNote';
import { Note } from './Note';
import { PathForm } from './PathForm';
import { ReadAt } from './ReadAt';
import { Statement } from './Statement';
import { Tables } from './Tables';
import { codeOf, Refused } from './why';

export interface FileProps {
  space: string;
  shared: boolean;
  write: boolean;
  file: SpaceFile;
  onBack: () => void;
  /** The file as it is after a write, or nothing when it is not at its place any more. */
  onChanged: (file: SpaceFile | undefined) => void;
}

/** Who wrote a version, as Muninn writes it: "user", "muninn", or a kind and an id. */
function Author({ by }: { by: string }) {
  const { t } = useTranslation();
  const [kind = '', id = ''] = by.split(':');
  const person = (kind === 'user' || kind === 'member') && id !== '';
  const nameOf = useNameOf([person ? id : undefined]);
  if (by === 'user') return t('page.data.by.user');
  if (by === 'muninn') return t('page.data.by.muninn');
  if (kind === 'key' && id) return t('page.data.by.key', { id: named(id, 60) });
  if (person) return <bdi>{named(nameOf.said(id), 100)}</bdi>;
  return <bdi>{named(by, 60)}</bdi>;
}

export function File({ space, shared, write, file, onBack, onChanged }: FileProps) {
  const { t, i18n } = useTranslation();
  const kindName = useKindName();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  const [said, setSaid] = useState('');
  const [moving, setMoving] = useState(false);
  // Another version, or the trash, would take the editor and what is typed in it away.
  const [editing, setEditing] = useState(false);
  const { act, busy, error } = useAct();
  const trashed = file.deleted_at !== null;

  /** Where the file is now, in the list or in the trash; a failure to read it is no failed write. */
  const find = async (trash: boolean) => {
    const [first, second] = [trash, !trash];
    return (await readFile(space, file, first)) ?? (await readFile(space, file, second));
  };
  const done = (words: string, next: SpaceFile | undefined) => {
    setSaid(words);
    setMoving(false);
    onChanged(next);
  };
  const change = (words: string, trash: boolean, work: () => Promise<Written>) =>
    void act(async () => {
      setSaid('');
      const { file: next } = await work();
      done(words, next ?? (await find(trash).catch(() => undefined)));
    });
  const again = () => void act(async () => onChanged(await find(trashed)));

  const base = file.version;
  const facts: [string, ReactNode][] = [
    [t('page.data.files.kind'), kindName(file.kind)],
    [t('page.data.files.size'), bytes(file.size, i18n.language)],
    [t('page.data.file.version'), base],
    [t('page.data.files.changed'), <Moment key="at" at={file.changed_at} />],
    [t('page.data.file.by'), <Author key="by" by={file.changed_by} />],
    [t('page.data.file.type'), <bdi key="type">{named(file.media_type)}</bdi>],
  ];
  if (file.tags.length > 0) {
    const tags = file.tags.slice(0, 30).map((tag) => named(tag, 60));
    if (file.tags.length > 30) tags.push('…');
    facts.push([t('page.data.file.tags'), <bdi key="tags">{tags.join(', ')}</bdi>]);
  }

  return (
    <section aria-label={t('page.data.file.section')} className="flex min-w-0 flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <button
          type="button"
          className="min-h-control w-fit cursor-pointer rounded-badge text-start text-body text-link underline-offset-2 hover:underline focus-visible:underline"
          onClick={onBack}
        >
          {t('page.data.file.back')}
        </button>
        <h2
          ref={head}
          tabIndex={-1}
          className="min-w-0 font-display text-dialog font-bold wrap-anywhere"
        >
          <bdi>{plain(file.path)}</bdi>
        </h2>
        {trashed && (
          <Banner tone="warning" title={t('page.data.file.trashed')}>
            {t('page.data.file.trashedAt', { at: moment(file.deleted_at ?? '') })}
          </Banner>
        )}
        <Card>
          <dl className="grid min-w-0 grid-cols-[var(--width-state)_minmax(0,1fr)] content-start gap-y-1 text-body">
            {facts.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-text-muted">{name}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex min-w-0 flex-wrap items-start gap-2 border-t border-border pt-3">
            <Download
              // What was said about one version is not said about the next.
              key={base}
              space={space}
              file={file}
              label={t('page.data.download.button', { size: bytes(file.size, i18n.language) })}
            />
            {write && !trashed && (
              <Button onClick={() => setMoving(true)} disabled={busy || moving || editing}>
                {t('page.data.file.move')}
              </Button>
            )}
            {write && trashed && (
              <Button
                variant="primary"
                loading={busy}
                onClick={() =>
                  change(t('page.data.file.wasRestored'), false, () =>
                    api<Written>('POST', spaceRoute(space, 'files', file.id, 'restore'), {
                      body: { base },
                    }),
                  )
                }
              >
                {t('page.data.file.restore')}
              </Button>
            )}
          </div>
        </Card>
        <p role="status" className="text-body empty:hidden">
          {said}
        </p>
        {moving && !editing && (
          <PathForm
            initial={file.path}
            help={t('page.data.file.moveHelp')}
            action={t('page.data.file.moveButton')}
            busy={busy}
            error={error}
            onCancel={() => setMoving(false)}
            onSend={(path) =>
              change(t('page.data.file.wasMoved'), false, () =>
                api<Written>('POST', spaceRoute(space, 'files', file.id, 'move'), {
                  body: { path, base },
                }),
              )
            }
          />
        )}
        {!moving && <Refused error={error} />}
        {codeOf(error) === 'version_conflict' && (
          <Button loading={busy} onClick={again}>
            {t('page.data.file.again')}
          </Button>
        )}
      </div>

      <Card className={titled} title={t('page.data.file.contents')}>
        <div className="flex min-w-0 flex-col divide-y divide-border *:py-3 [&>section>div:first-child]:items-center *:first:pt-1 *:last:pb-1">
          {file.kind === 'table' &&
            (trashed ? (
              <p className="text-body text-text-muted">{t('page.data.table.trashed')}</p>
            ) : (
              <Tables key={base} space={space} file={file} />
            ))}
          {(file.kind === 'note' || file.kind === 'text') && (
            <Note
              key={`text ${base} ${trashed}`}
              space={space}
              file={file}
              edits={write && !trashed && file.kind === 'note'}
              onSaved={done}
              onAgain={again}
              onEditing={setEditing}
            />
          )}
          {(file.kind === 'vectors' || file.kind === 'blob') && (
            <p className="text-body text-text-muted">{t('page.data.file.onlyDownload')}</p>
          )}
          <Versions
            key={`versions ${base} ${trashed}`}
            space={space}
            file={file}
            busy={busy}
            onNewest={
              write && !trashed && !editing
                ? (version) =>
                    change(t('page.data.versions.made', { version }), false, () =>
                      api<Written>('POST', spaceRoute(space, 'files', file.id, 'restore'), {
                        body: { base, version },
                      }),
                    )
                : undefined
            }
          />
        </div>
      </Card>
      {shared && file.kind === 'table' && !trashed && (
        <Statement
          space={space}
          file={file}
          write={write}
          onSaved={async (words) => done(words, await find(false).catch(() => undefined))}
          onAgain={again}
        />
      )}
      {write && !trashed && (
        // What takes the file away stands apart, at the end.
        <Ending text={t('page.data.file.trashText')}>
          <Button
            variant="danger"
            loading={busy}
            disabled={editing}
            onClick={() =>
              change(t('page.data.file.wasTrashed'), true, () =>
                api<Written>('DELETE', spaceRoute(space, 'files', file.id), {
                  headers: { 'odin-base': String(base) },
                }),
              )
            }
          >
            {t('page.data.file.trash')}
          </Button>
        </Ending>
      )}
    </section>
  );
}

interface VersionsProps {
  space: string;
  file: SpaceFile;
  busy: boolean;
  onNewest: ((version: number) => void) | undefined;
}

function Versions({ space, file, busy, onNewest }: VersionsProps) {
  const { t, i18n } = useTranslation();
  const { versions } = useSpaceShelf();
  const key = keyOf(file);
  const look = versions.of(key);
  return (
    <Section
      level={3}
      title={t('page.data.versions.heading')}
      actions={
        <Button
          loading={look.busy}
          onClick={() => void versions.run(key, (signal) => readVersions(space, file.id, signal))}
        >
          {t('page.data.versions.show')}
        </Button>
      }
    >
      <Refused error={look.error} />
      <ReadAt at={look.at} />
      {look.value && (
        <DataTable
          rows={look.value.toSorted((a, b) => b.version - a.version)}
          rowId={(row) => String(row.version)}
          empty={{ title: t('page.data.versions.none') }}
          labels={{ table: t('page.data.versions.title') }}
          columns={[
            {
              id: 'version',
              header: t('page.data.file.version'),
              align: 'end',
              cell: ({ row }) => row.original.version,
            },
            {
              id: 'size',
              header: t('page.data.files.size'),
              align: 'end',
              cell: ({ row }) => bytes(row.original.size, i18n.language),
            },
            {
              id: 'at',
              header: t('page.data.files.changed'),
              cell: ({ row }) => <Moment at={row.original.at} />,
            },
            {
              id: 'by',
              header: t('page.data.file.by'),
              cell: ({ row }) => <Author by={row.original.author} />,
            },
            {
              id: 'do',
              header: t('common.actions'),
              cell: ({ row }) => {
                const { version, size } = row.original;
                return (
                  <span className="flex flex-wrap items-start gap-2">
                    <Download
                      space={space}
                      file={{ id: file.id, path: file.path, version, size }}
                      label={t('page.data.versions.download', { version })}
                    />
                    {onNewest && version !== file.version && (
                      <Button loading={busy} onClick={() => onNewest(version)}>
                        {t('page.data.versions.newest', { version })}
                      </Button>
                    )}
                  </span>
                );
              },
            },
          ]}
        />
      )}
    </Section>
  );
}
