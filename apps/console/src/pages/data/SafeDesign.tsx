// The page "Safe": the sections of the portal's safe, in order.
import { Button, ConfirmDialog, PageHeader, SortableList, State, Switch } from '@iraven/odin-ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../../api/client';
import { shown } from '../../api/errors';
import { useTemplateSteps, useViews, viewKeys, viewRoute } from '../../api/hooks/muninn';
import type { AdminView, ViewNew } from '../../api/hooks/muninn';
import { useSetting } from '../../api/hooks/odin';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { useAct } from '../access/useAct';
import { bodyOf, draftOf, languages } from './safe/draft';
import { Editor } from './safe/Editor';
import { useRefusalWords } from './safe/refusal';
import { foldersOf, inputOf, tablesOf, titleOf } from './safe/template';

/** The server takes no more sections than this. */
const MOST = 30;

export default function SafeDesign({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const may = useMember().can('muninn.config.write');
  const views = useViews();
  const steps = useTemplateSteps();
  const client = useQueryClient();
  const [open, setOpen] = useState<AdminView | 'new'>();
  const [removing, setRemoving] = useState<AdminView>();
  const [refused, setRefused] = useState<{ name: string; why: string }[]>([]);
  const { act, busy, error } = useAct();
  const why = useRefusalWords();
  const installed = useSetting('odin.portal.default_language');
  const reload = () => client.invalidateQueries({ queryKey: viewKeys });
  const change = (work: () => Promise<unknown>) =>
    void act(async () => {
      try {
        await work();
      } finally {
        await reload();
      }
    });

  const all = views.data ?? [];
  // What the template holds that no section shows yet.
  const has = (kind: 'notes' | 'table', at: string) =>
    all.some(({ source }) =>
      kind === 'notes' ? source.folder === at : `${source.file ?? ''} ${source.table ?? ''}` === at,
    );
  // The server wants a title in the portal's default language; a template holds none, so each
  // language gets the name of the source.
  const value = installed.data?.value;
  const spoken = [...new Set([...languages, ...(typeof value === 'string' ? [value] : [])])];
  const called = (path: string) => Object.fromEntries(spoken.map((one) => [one, titleOf(path)]));
  // Nothing is offered before it is known which sections there are.
  const known = views.data !== undefined && !installed.isPending;
  const missing: ViewNew[] = [
    ...foldersOf(steps.data ?? [])
      .filter((folder) => !has('notes', folder))
      .map((folder) => bodyOf({ ...draftOf(), title: called(folder), folder })),
    ...tablesOf(steps.data ?? [])
      .filter((one) => !has('table', `${one.file} ${one.table}`))
      .map((one) =>
        bodyOf({
          ...draftOf(),
          kind: 'table',
          title: called(one.table),
          file: one.file,
          table: one.table,
          columns: one.columns.map((column) => ({
            name: column.name,
            label: { en: titleOf(column.name) },
            input: inputOf(column.type),
            in_list: true,
          })),
        }),
      ),
  ];
  const proposed = known ? missing.slice(0, Math.max(MOST - all.length, 0)) : [];

  /** One after the other, as each takes the next place; a refused one does not stop the others. */
  const start = () =>
    change(async () => {
      setRefused([]);
      const not: { name: string; why: string }[] = [];
      for (const body of proposed) {
        try {
          await api('POST', viewRoute(), { body });
        } catch (thrown) {
          const { folder, file, table } = body.source;
          not.push({ name: folder ?? `${file}: ${table}`, why: why(thrown) });
        }
      }
      setRefused(not);
    });

  const actions = may && (
    <div className="flex flex-wrap gap-2">
      {proposed.length > 0 && (
        <Button loading={busy} onClick={start}>
          {t('page.safeDesign.fromTemplate', { count: proposed.length })}
        </Button>
      )}
      <Button variant="primary" disabled={all.length >= MOST} onClick={() => setOpen('new')}>
        {t('page.safeDesign.new')}
      </Button>
    </div>
  );

  const nameOf = (view: AdminView) =>
    view.title[i18n.language] ?? view.title['en'] ?? Object.values(view.title)[0] ?? view.id;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} description={t('page.safeDesign.description')} actions={actions} />
      {Boolean(error) && (
        <p role="alert" className="text-body text-danger wrap-anywhere">
          {shown(i18n, error).message}
        </p>
      )}
      {refused.length > 0 && (
        <div role="alert" className="flex min-w-0 flex-col gap-1 text-body text-danger">
          <p>{t('page.safeDesign.notMade', { count: refused.length })}</p>
          <ul>
            {refused.map((one) => (
              <li key={one.name} className="wrap-anywhere">
                {t('page.safeDesign.notMadeEach', one)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <PageState
        query={views}
        isEmpty={(data) => data.length === 0}
        empty={{ title: t('page.safeDesign.none'), text: t('page.safeDesign.noneText') }}
      >
        {(data) => (
          <SortableList
            label={t('page.safeDesign.sections')}
            readOnly={!may || busy}
            items={data.map((view) => ({ id: view.id, name: nameOf(view), view }))}
            onOrder={(ids) => change(() => api('POST', viewRoute('order'), { body: { ids } }))}
            labels={{
              up: (name) => t('page.safeDesign.up', { name }),
              down: (name) => t('page.safeDesign.down', { name }),
            }}
          >
            {({ view, name }) => (
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-body font-semibold wrap-anywhere">{name}</p>
                  <p className="text-small text-text-muted wrap-anywhere">
                    {[
                      t(`page.safeDesign.kinds.${view.kind}`),
                      view.source.folder ??
                        (view.source.file
                          ? `${view.source.file}: ${view.source.table ?? ''}`
                          : t('page.safeDesign.memorySource')),
                      view.visible_to === 'all'
                        ? t('page.safeDesign.everyone')
                        : t('page.safeDesign.someGroups', { count: view.visible_to.length }),
                    ].join(' · ')}
                  </p>
                  <State tone={view.enabled ? 'success' : 'off'}>
                    {view.enabled ? t('page.safeDesign.on') : t('page.safeDesign.off')}
                  </State>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {may && (
                    <Switch
                      label={t('page.safeDesign.switch', { name })}
                      labelHidden
                      checked={view.enabled}
                      disabled={busy}
                      onCheckedChange={(enabled) =>
                        change(() =>
                          api('PATCH', viewRoute(view.id), {
                            body: { enabled, version: view.version },
                          }),
                        )
                      }
                    />
                  )}
                  <Button onClick={() => setOpen(view)}>
                    {may
                      ? t('page.safeDesign.edit', { name })
                      : t('page.safeDesign.look_at', { name })}
                  </Button>
                  {may && (
                    <Button onClick={() => setRemoving(view)}>
                      {t('page.safeDesign.remove', { name })}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </SortableList>
        )}
      </PageState>
      {open && (
        <Editor
          view={open === 'new' ? undefined : open}
          readOnly={!may}
          onClose={() => setOpen(undefined)}
        />
      )}
      {removing && (
        <Remove
          view={removing}
          name={nameOf(removing)}
          onClose={() => setRemoving(undefined)}
          onRemoved={reload}
        />
      )}
    </div>
  );
}

/** It has its own failure: what else failed on the page is not said here. */
function Remove(props: {
  view: AdminView;
  name: string;
  onClose: () => void;
  onRemoved: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const { act, error } = useAct();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={t('page.safeDesign.removeTitle')}
      description={t('page.safeDesign.removeText')}
      name={props.name}
      {...(Boolean(error) && { error: shown(i18n, error).message })}
      onConfirm={async () => {
        await act(async () => {
          await api('DELETE', viewRoute(props.view.id));
          await props.onRemoved();
        });
        props.onClose();
      }}
      labels={{
        prompt: (name) => t('common.typeToConfirm', { name }),
        confirm: t('page.safeDesign.removeConfirm'),
        cancel: t('common.cancel'),
      }}
    />
  );
}
