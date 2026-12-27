// The frame of the console.
import {
  AppShell,
  BottomBar,
  Button,
  Logo,
  Menu,
  PageTabs,
  SearchButton,
  Sidebar,
  tabClass,
  tabList,
  Toaster,
} from '@iraven/odin-ui';
import { Keeper } from './Keeper';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { useMember, useSignOut } from '../auth/useMember';
import { Banners, useOpenAlerts } from './Banners';
import { useBrand } from './brand';
import { CommandMenu } from './CommandMenu';
import { navigation, placeOf } from './nav';
import type { Place } from './nav';
import { choose as chooseLanguage, languages } from '../language';
import { isThemeChoice, themeChoices, useTheme } from './theme';
import { useNameOf } from './useNameOf';

const roles = ['owner', 'admin', 'developer', 'reader', 'manager'];
const isRole = (role: string) => roles.includes(role);

/** The places in the bar at the bottom of a phone. */
const inBar = ['overview', 'traces', 'spending'];

/** The first letters of the member, not of the installation: that has its logo. */
const mark =
  'grid size-control shrink-0 place-items-center rounded-full bg-chosen text-small font-semibold text-text';

/** The first letter of each word, or of an address. */
const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .map((word) => [...word][0]?.toUpperCase() ?? '')
    .join('');

/** The keys that open the command menu, as this computer names them. */
const keys = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';

export function Shell({ go, children }: { go: (url: string) => void; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { pathname, search } = useLocation();
  const member = useMember();
  const signOut = useSignOut();
  const brand = useBrand();
  const { choice, choose } = useTheme();
  const open = useOpenAlerts().data;
  const [menu, setMenu] = useState(false);

  const sections = navigation(member.can, member.isOn);
  const places = sections.flatMap((section) => section.places);
  const at = placeOf(pathname, search);
  const here = places.find((place) => place.id === at?.place);
  const count = open?.alerts.length ?? 0;
  const bell = t(open?.more ? 'common.alertsMore' : 'common.alertsOpen', { count });
  const counted = member.can('odin.alerts.read') && count > 0;
  const badge = counted && (
    <>
      <span aria-hidden>{count}</span>
      <span className="sr-only">{bell}</span>
    </>
  );
  // A renewal of the session brings no name: the record of the member is asked for it.
  const own = useNameOf([member.id]);
  const name = member.name || own.name(member.id) || member.email || t('common.member');
  const href = (place: Place) => place.tabs[0]!.to;

  const item = (place: Place) => ({
    id: place.id,
    label: t(`nav.place.${place.id}`),
    href: href(place),
    current: place.id === at?.place,
    badge: place.id === 'overview' ? badge : undefined,
  });

  const header = (
    <header className="flex min-w-0 flex-col gap-3">
      <p className="flex min-w-0 items-center gap-2 px-2 pt-2 md:max-lg:px-0">
        <Logo src={brand.logo} srcDark={brand.logoDark} small />
        <span className="min-w-0 font-display text-name font-bold wrap-anywhere md:max-lg:sr-only">
          {brand.name}
        </span>
      </p>
      <SearchButton label={t('common.menu')} keys={keys} onClick={() => setMenu(true)} />
    </header>
  );
  const column = (head?: ReactNode) => (
    <Sidebar
      header={head}
      groups={sections.map(({ section, places: list }) => ({
        id: section,
        items: list.map((place) => ({
          ...item(place),
          icon: <place.icon aria-hidden />,
        })),
      }))}
      footer={
        <Menu
          // A renewal brings no name: after a reload there is only this word.
          trigger={
            <Button
              variant="quiet"
              className="w-full! justify-start! px-1! text-start md:max-lg:px-0!"
              icon={
                <span aria-hidden className={mark}>
                  {initials(name).slice(0, 2)}
                </span>
              }
            >
              <span className="flex min-w-0 flex-col items-start md:max-lg:sr-only">
                <span className="max-w-full truncate">{name}</span>
                {isRole(member.role) && (
                  <span className="text-small font-regular text-text-muted">
                    {t(`common.role.${member.role}`)}
                  </span>
                )}
              </span>
            </Button>
          }
          items={[
            {
              id: 'theme',
              label: t('common.theme.label'),
              value: choice,
              options: themeChoices.map((one) => ({ value: one, label: t(`common.theme.${one}`) })),
              onValueChange: (value) => isThemeChoice(value) && choose(value),
            },
            {
              id: 'language',
              label: t('common.language'),
              value: i18n.language,
              options: Object.entries(languages).map(([value, label]) => ({ value, label })),
              onValueChange: (value) => void chooseLanguage(value).catch(() => undefined),
            },
            // My account is the portal's, at the root of the installation.
            ...(member.isOn('draupnir')
              ? [{ id: 'account', label: t('common.account'), onSelect: () => go('/') }]
              : []),
            { id: 'signOut', label: t('common.signOut'), onSelect: signOut },
          ]}
        />
      }
      labels={{ nav: t('common.navigation') }}
      renderLink={(item, content) => <Link to={item.href}>{content}</Link>}
    />
  );

  // The page shows them under its title (PageHeader).
  const tabs = here &&
    here.tabs.length > 1 &&
    here.tabs.some((tab) => tab.path.split('?')[0] === pathname) && (
      <nav aria-label={t(`nav.place.${here.id}`)} className={tabList}>
        {here.tabs.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={tab.to === at?.tab ? 'page' : undefined}
            className={tabClass(tab.to === at?.tab)}
          >
            {t(`nav.${tab.label}`)}
          </Link>
        ))}
      </nav>
    );

  return (
    <>
      <Keeper />
      <AppShell
        labels={{ skip: t('common.skip') }}
        sidebar={column(header)}
        bottomBar={
          <BottomBar
            items={places
              .filter((place) => inBar.includes(place.id))
              .map((place) => ({ ...item(place), icon: <place.icon aria-hidden /> }))}
            onSearch={() => setMenu(true)}
            elsewhere={here !== undefined && !inBar.includes(here.id)}
            renderLink={({ href: to }, content) => <Link to={to}>{content}</Link>}
            labels={{
              nav: t('common.shortcuts'),
              search: t('common.searchShort'),
              all: t('common.all'),
              close: t('common.close'),
            }}
          >
            {/* The name and the search are on the page already. */}
            {column()}
          </BottomBar>
        }
        banners={<Banners />}
      >
        <PageTabs value={tabs}>{children}</PageTabs>
      </AppShell>
      <CommandMenu open={menu} onOpenChange={setMenu} />
      <Toaster labels={{ notifications: t('common.notifications'), close: t('common.close') }} />
    </>
  );
}
