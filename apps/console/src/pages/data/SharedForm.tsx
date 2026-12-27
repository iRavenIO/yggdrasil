// Making a shared space, or changing its name, its description and who reaches it. A change says which
// version it was written from. Nobody is chosen for the member: a space for every user is a press.
import { Button, Dialog, Field, Input, MultiSelect, Radio, Textarea } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ApiError } from '../../api/client';
import { detail } from '../../api/errors';
import { useGroups } from '../../api/hooks/accounts';
import { sharedRoute } from '../../api/hooks/muninn';
import type { SharedSpace, SharedSpaceWrite } from '../../api/hooks/muninn';
import { useAct } from '../access/useAct';
import { named } from './names';
import { groupsOf, Refused, useWhy } from './why';

export interface SharedFormProps {
  space?: SharedSpace;
  /** Reads what is stored now, after a change by somebody else. */
  onAgain?: () => Promise<{ data: SharedSpace | undefined }>;
  onClose: () => void;
  onSaved: (space: SharedSpace) => void;
}

const start = (space: SharedSpace | undefined) => ({
  name: space?.name ?? '',
  description: space?.description ?? '',
  who: space ? (space.read === 'all_users' ? 'all' : 'groups') : '',
  read: space && space.read !== 'all_users' ? space.read : [],
  write: space?.write ?? [],
});

export function SharedForm({ space, onAgain, onClose, onSaved }: SharedFormProps) {
  const { t } = useTranslation();
  const why = useWhy();
  const groups = useGroups();
  const [value, setValue] = useState(() => start(space));
  const [version, setVersion] = useState(space?.version);
  const [need, setNeed] = useState<{ name?: string; who?: string }>({});
  const { act, busy, error } = useAct();
  const set = (next: Partial<typeof value>) => setValue({ ...value, ...next });

  const options = (chosen: string[]) => {
    const known = (groups.data?.groups ?? []).map((one) => ({
      value: one.id,
      label: named(one.name, 80),
    }));
    // One that is gone stays in the list, or it could not be taken out.
    const gone = chosen.filter((id) => !known.some((one) => one.value === id));
    return [...known, ...gone.map((id) => ({ value: id, label: id }))];
  };

  const save = () => {
    const missing = {
      ...(!value.name.trim() && { name: t('page.shared.needName') }),
      ...(!value.who && { who: t('page.shared.needWho') }),
      ...(value.who === 'groups' && value.read.length === 0 && { who: t('page.shared.needGroup') }),
    };
    setNeed(missing);
    if (Object.keys(missing).length > 0) return;
    const body: SharedSpaceWrite = {
      ...(version !== undefined && { version }),
      name: value.name.trim(),
      description: value.description,
      read: value.who === 'all' ? 'all_users' : value.read,
      write: value.write,
    };
    void act(async () => {
      const saved = space
        ? await api<SharedSpace>('PATCH', sharedRoute(space.id), { body })
        : await api<SharedSpace>('POST', sharedRoute(), { body });
      onSaved(saved);
    });
  };

  // A refusal that names groups is said with their names.
  const about = groupsOf(error);
  const reason = error instanceof ApiError ? detail(error.details, 'reason') : '';
  const list = about
    .map((id) => named(groups.data?.groups.find((one) => one.id === id)?.name ?? id, 60))
    .join(', ');
  const conflict =
    space !== undefined &&
    error instanceof ApiError &&
    error.code === 'version_conflict' &&
    reason !== 'taken';

  return (
    <Dialog
      open
      onOpenChange={() => !busy && onClose()}
      title={t(space ? 'page.shared.changeTitle' : 'page.shared.make')}
      labels={{ close: t('common.cancelClose') }}
      footer={
        <>
          <Button data-cancel onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" loading={busy} onClick={save}>
            {t(space ? 'page.shared.save' : 'page.shared.makeButton')}
          </Button>
        </>
      }
    >
      <div className="flex min-w-0 flex-col gap-4">
        <Field label={t('page.shared.name')} error={need.name}>
          <Input value={value.name} onChange={(event) => set({ name: event.target.value })} />
        </Field>
        <Field label={t('page.shared.description')}>
          <Textarea
            rows={2}
            value={value.description}
            onChange={(event) => set({ description: event.target.value })}
          />
        </Field>
        <Field label={t('page.shared.read')} error={need.who}>
          <Radio
            value={value.who}
            onValueChange={(who) => set({ who })}
            options={[
              { value: 'all', label: t('page.shared.allUsers') },
              { value: 'groups', label: t('page.shared.groups') },
            ]}
          />
        </Field>
        {value.who === 'groups' && (
          <Field label={t('page.shared.readGroups')}>
            <MultiSelect
              options={options(value.read)}
              value={value.read}
              onValueChange={(read) => set({ read })}
              loading={groups.isPending}
              labels={{ placeholder: t('common.choose'), remove: t('common.remove') }}
            />
          </Field>
        )}
        <Field label={t('page.shared.write')} help={t('page.shared.writeHelp')}>
          <MultiSelect
            options={options(value.write)}
            value={value.write}
            onValueChange={(write) => set({ write })}
            loading={groups.isPending}
            labels={{ placeholder: t('common.choose'), remove: t('common.remove') }}
          />
        </Field>
        <Refused error={groups.error} onRetry={() => void groups.refetch()} />
        {about.length > 0 ? (
          <p role="alert" className="text-body text-danger wrap-anywhere">
            {reason === 'not_in_read'
              ? t('page.shared.notInRead', { groups: list })
              : t('page.shared.unknownGroups', { groups: list })}
          </p>
        ) : conflict ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-body text-danger">
            <p>{why(error).message}</p>
            <Button
              onClick={() =>
                void act(async () => {
                  const { data } = (await onAgain?.()) ?? {};
                  if (!data) return;
                  setValue(start(data));
                  setVersion(data.version);
                })
              }
            >
              {t('page.shared.take')}
            </Button>
          </div>
        ) : (
          <Refused error={error} of="shared" />
        )}
      </div>
    </Dialog>
  );
}
