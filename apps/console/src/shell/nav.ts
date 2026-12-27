// The places of the navigation with their tabs, and the ids of the command menu, from the table of
// router.tsx. A tab whose page is not built yet, or that the role may not read, is not there.
import {
  Activity,
  Boxes,
  ClipboardCheck,
  Database,
  Gauge,
  KeyRound,
  Settings,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { IsOn } from '../api/products';
import { isBuilt, pages } from '../router';
import type { Page } from '../router';

type Can = (permission: string) => boolean;
const everything: IsOn = () => true;

export type Section = 'watch' | 'steer' | 'run';

interface TabRow {
  path: string;
  /** The word under nav, where the tab says something else than the page. */
  label?: string;
  /** The query that makes this tab of a page that has two. */
  query?: string;
}

interface PlaceRow {
  id: string;
  section: Section;
  icon: LucideIcon;
  tabs: TabRow[];
  /** Pages of the place that are no tab of it. */
  also?: string[];
}

const table: PlaceRow[] = [
  {
    id: 'overview',
    section: 'watch',
    icon: Gauge,
    tabs: [{ path: '/' }],
    also: ['/alerts'],
  },
  {
    id: 'traces',
    section: 'watch',
    icon: Activity,
    tabs: [{ path: '/traces', label: 'tab.calls' }, { path: '/sessions' }, { path: '/live' }],
  },
  {
    id: 'quality',
    section: 'watch',
    icon: ClipboardCheck,
    tabs: [
      { path: '/review' },
      { path: '/scores' },
      { path: '/prompts' },
      { path: '/datasets' },
      { path: '/experiments' },
      { path: '/judges' },
    ],
  },
  {
    id: 'models',
    section: 'steer',
    icon: Boxes,
    tabs: [{ path: '/names' }, { path: '/models' }, { path: '/providers' }, { path: '/health' }],
  },
  {
    id: 'rules',
    section: 'steer',
    icon: Shield,
    tabs: [{ path: '/guards' }, { path: '/rules' }, { path: '/try-call' }],
  },
  {
    id: 'spending',
    section: 'steer',
    icon: Wallet,
    tabs: [
      { path: '/ceilings' },
      { path: '/usage' },
      { path: '/ceilings', label: 'tab.limits', query: 'tab=limits' },
    ],
  },
  {
    id: 'people',
    section: 'run',
    icon: Users,
    tabs: [{ path: '/members' }, { path: '/users' }, { path: '/groups' }, { path: '/signin' }],
  },
  {
    id: 'keys',
    section: 'run',
    icon: KeyRound,
    tabs: [{ path: '/keys' }, { path: '/clients' }, { path: '/start' }],
  },
  {
    id: 'data',
    section: 'run',
    icon: Database,
    tabs: [
      { path: '/spaces' },
      { path: '/shared' },
      { path: '/templates' },
      { path: '/safe-design' },
    ],
  },
  {
    id: 'settings',
    section: 'run',
    icon: Settings,
    tabs: [
      { path: '/settings', label: 'tab.general' },
      { path: '/brand' },
      { path: '/portal' },
      { path: '/mail' },
      { path: '/webhooks' },
      { path: '/documents' },
      { path: '/resources' },
      { path: '/events' },
    ],
  },
];

const allowed = (needs: readonly string[], can: Can) => needs.every(can);
/** Whether the page of this path is built, installed and may be read. */
export const opens = (path: string, can: Can, isOn: IsOn = everything) =>
  readable(rowOf(path), can, isOn);
const rowOf = (path: string) => pages.find((page) => page.path === path);

export interface Tab {
  /** The address the tab opens. */
  to: string;
  path: string;
  /** The word under nav. */
  label: string;
}

export interface Place {
  id: string;
  icon: LucideIcon;
  /** The pages of the place that the role may read; at least one. */
  tabs: Tab[];
}

const readable = (row: Page | undefined, can: Can, isOn: IsOn): row is Page =>
  row !== undefined && isBuilt(row) && row.products.every(isOn) && allowed(row.needs, can);

export function navigation(
  can: Can,
  isOn: IsOn = everything,
): { section: Section; places: Place[] }[] {
  const sections: Section[] = ['watch', 'steer', 'run'];
  return sections
    .map((section) => ({
      section,
      places: table
        .filter((place) => place.section === section)
        .map(({ id, icon, tabs }) => ({
          id,
          icon,
          tabs: tabs.flatMap(({ path, label, query }) => {
            const row = rowOf(path);
            if (!readable(row, can, isOn)) return [];
            const to = query ? `${path}?${query}` : path;
            return [{ to, path, label: label ?? row.label }];
          }),
        }))
        .filter((place) => place.tabs.length > 0),
    }))
    .filter((entry) => entry.places.length > 0);
}

const under = (pathname: string, path: string) =>
  pathname === path || (path !== '/' && pathname.startsWith(`${path}/`));

/** The place and the tab an address belongs to. */
export function placeOf(pathname: string, search: string) {
  const asked = new URLSearchParams(search);
  for (const place of table) {
    const tabs = place.tabs.filter((tab) => under(pathname, tab.path));
    const tab =
      tabs.find(
        (one) => one.query && asked.get('tab') === new URLSearchParams(one.query).get('tab'),
      ) ?? tabs.find((one) => !one.query);
    if (tab) return { place: place.id, tab: tab.query ? `${tab.path}?${tab.query}` : tab.path };
    if (place.also?.some((path) => under(pathname, path)))
      return { place: place.id, tab: undefined };
  }
  return undefined;
}

// The product whose banner a page shows.
const products = {
  home: undefined,
  access: 'heimdall',
  models: 'huginn',
  traces: 'saga',
  data: 'muninn',
  platform: 'odin',
} as const;

export function productOf(pathname: string) {
  const first = pathname.split('/')[1] ?? '';
  const row = pages.find((page) => page.path === `/${first}`);
  if (!row) return undefined;
  return row.path === '/alerts' ? 'odin' : products[row.group];
}

// The page an id opens, by its prefix. A call's id is the id of its trace.
const prefixes: Record<string, string> = {
  usr: '/users',
  grp: '/groups',
  key: '/keys',
  cli: '/clients',
  nam: '/names',
  prv: '/providers',
  mdl: '/models',
  whk: '/webhooks',
  cal: '/traces',
  spc: '/shared',
};
// The form of an id: a ULID in lower-case Crockford base32.
const ulid = /^[0-7][0-9a-hjkmnp-tv-z]{25}$/;

// The second net, under `isPerson`: a key of Odin, keys as the providers of Huginn's drivers and
// webhooks write them, and a token.
const secrets = [/^(odk_|sk[-_]|whsec_|bearer\s)/i, /^(AIza|AQ\.|eyJ)/];
export const isSecret = (text: string) => secrets.some((one) => one.test(text.trim()));
/** Text in the form of an id of Odin, whole or in part. */
export const isId = (text: string) => /^[a-z]{3}_/.test(text.trim());

const address = /^[\p{L}\p{M}\d._%+'-]{1,64}@([\p{L}\p{M}\d-]{1,63}\.){1,8}[\p{L}\p{M}]{2,24}$/u;
// Letters of any script with the signs of names; the two joiners stand inside Persian and Indic names.
const letters = /^(?:[\p{L}\p{M}'’‘.,\-‐·・]|\u200c|\u200d)+$/u;
const signs = /['’‘.,\-‐·・]/u;
// Scripts that write a whole name without a space.
const unspaced =
  /^(?:[\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}\p{scx=Tibetan}\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]|[\p{M}'’‘.,\-‐·・])+$/u;

/**
 * Whether a text has the form of a name of a person or of an address, and may be sent to the search of
 * people. Everything else stays in the browser: what is pasted by mistake may be a password, and no
 * list of the forms of keys is ever whole.
 */
export function isPerson(text: string): boolean {
  const typed = text.trim();
  if (typed.length > 100 || !/\p{L}/u.test(typed) || isSecret(typed) || isId(typed)) return false;
  if (address.test(typed)) return true;
  return typed.split(/\s+/).every((run) => {
    if (unspaced.test(run)) return true;
    const words = run.split(signs).filter(Boolean);
    return (
      letters.test(run) &&
      run.length <= 30 &&
      words.length <= 3 &&
      // "McDonald" changes once from small to capital; a random text does it again and again.
      words.every((word) => (word.match(/\p{Ll}\p{Lu}/gu) ?? []).length <= 2)
    );
  });
}

/**
 * The page that a pasted id names. The text is put into a path only after its form is checked, so
 * that it can never lead to another place.
 */
export function idTarget(text: string, can: Can, isOn: IsOn = everything) {
  const id = text.trim();
  const [, prefix = '', rest = ''] = /^([a-z]{3})_(.*)$/.exec(id) ?? [];
  if (!Object.hasOwn(prefixes, prefix) || !ulid.test(rest)) return undefined;
  const list = prefixes[prefix];
  const row = pages.find((page) => page.path === `${list}/:id`);
  if (!row || !row.products.every(isOn) || !allowed(row.needs, can)) return undefined;
  return { id, path: `${list}/${encodeURIComponent(id)}`, isTrace: list === '/traces' };
}
