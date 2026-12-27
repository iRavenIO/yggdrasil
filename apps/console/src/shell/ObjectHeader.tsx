import { Breadcrumbs, CopyButton, PageHeader } from '@iraven/odin-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useMember } from '../auth/useMember';
import { navigation, placeOf } from './nav';

export interface ObjectHeaderProps {
  /** The list the object is in. */
  list: { to: string; label: string };
  /** Not there for one that is not made yet. */
  id?: string;
  name: string;
  /** How the object is used now, in one line. */
  line?: ReactNode;
  actions?: ReactNode;
}

/** The top of the page of one object: its trail, its name, how it is used and its id. */
export function ObjectHeader({ list, id, name, line, actions }: ObjectHeaderProps) {
  const { t } = useTranslation();
  const member = useMember();
  const [path = ''] = list.to.split('?');
  const at = placeOf(path, '');
  const place = navigation(member.can, member.isOn)
    .flatMap((section) => section.places)
    .find((one) => one.id === at?.place);
  const above = place && t(`nav.place.${place.id}`);
  const trail = [
    ...(place && above && above !== list.label
      ? [{ id: 'place', label: above, href: place.tabs[0]!.to }]
      : []),
    { id: 'list', label: list.label, href: list.to },
  ];
  return (
    <PageHeader
      breadcrumbs={
        <Breadcrumbs
          labels={{ nav: t('common.trail') }}
          linkLast
          items={trail}
          renderLink={(item) => <Link to={item.href!}>{item.label}</Link>}
        />
      }
      title={name}
      description={line}
      actions={
        <>
          {actions}
          {id && (
            // Alone and without a ground, its icon stands on the edge of the page where it begins a line.
            // Beside the title the room of the button takes the place.
            <div className={actions ? 'md:-me-4' : '-ms-4 md:-me-4'}>
              <CopyButton
                variant="quiet"
                text={id}
                label={t('common.copyId')}
                copied={t('common.copied')}
                failed={t('common.copyFailed')}
              />
            </div>
          )}
        </>
      }
    />
  );
}
