import { CommandMenu as Menu } from '@iraven/odin-ui';
import type { CommandGroup, CommandItem } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useMember } from '../auth/useMember';
import { actions } from './actions';
import { idTarget, navigation } from './nav';
import { useThings } from './things';
import type { Thing } from './things';

export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can, isOn } = useMember();
  const [query, setQuery] = useState('');
  const target = idTarget(query, can, isOn);
  const { objects, people, waiting, unasked, failed } = useThings(query);
  const item = (id: string, label: string, to: string, more?: Partial<CommandItem>) => ({
    id,
    label,
    onSelect: () => void navigate(to),
    ...more,
  });
  const thing = (one: Thing, keywords: string[] = []) =>
    item(`${one.kind}:${one.id}`, one.label, one.to, {
      detail: one.detail ?? t(`common.kind.${one.kind}`),
      keywords,
    });

  // In the order in which they come, so that nothing that is read later moves what stands.
  const groups: CommandGroup[] = navigation(can, isOn)
    .flatMap((section) => section.places)
    .map((place) => ({
      heading: t(`nav.place.${place.id}`),
      items: place.tabs.map((tab) => item(tab.to, t(`nav.${tab.label}`), tab.to)),
    }));
  groups.push({
    heading: t('common.do'),
    items: actions(can, isOn).map((one) =>
      item(`do:${one.id}`, t(`common.action.${one.id}`), one.to),
    ),
  });
  // The menu shows an item whose words hold what is typed.
  const words = groups.flatMap((group) => group.items.map((one) => one.label.toLocaleLowerCase()));
  const typed = query.trim().toLocaleLowerCase();
  if (objects.count > 0) {
    groups.push({
      heading: t(objects.count > objects.shown.length ? 'common.objectsCut' : 'common.objects', {
        shown: objects.shown.length,
        count: objects.count,
      }),
      items: objects.shown.map((one) => thing(one)),
    });
  }
  if (people.length > 0) {
    groups.push({
      heading: t('common.people'),
      items: people.map((one) => thing(one, [query.trim()])),
    });
  }
  if (target) {
    groups.push({
      heading: t('common.byId'),
      items: [
        item(
          `id:${target.id}`,
          t(target.isTrace ? 'common.openTrace' : 'common.open', { id: target.id }),
          target.path,
          { keywords: [target.id] },
        ),
      ],
    });
  }
  const none =
    !target && people.length + objects.count === 0 && !words.some((word) => word.includes(typed));
  return (
    <Menu
      groups={groups}
      open={open}
      loading={waiting && none}
      onOpenChange={(next) => {
        if (!next) setQuery('');
        onOpenChange(next);
      }}
      onQueryChange={setQuery}
      labels={{
        title: t('common.menu'),
        search: t('common.search'),
        empty: t(
          failed ? 'common.nothingFailed' : unasked ? 'common.nothingPerson' : 'common.nothing',
        ),
        loading: t('common.loading'),
      }}
    />
  );
}
