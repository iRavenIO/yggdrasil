// The one table of the pages. The routes, the navigation (shell/nav.ts) and the command menu are built
// from it.
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import type { Product } from './api/products';
import { useMember } from './auth/useMember';
import { leastRole } from './permissions';
import { useBrandName } from './shell/brand';
import { useKeptFocus } from './shell/kept-focus';
import { navigation } from './shell/nav';
import { LoadFailed, NoPermission, NotFound, PageComing } from './shell/states';

export type Group = 'home' | 'access' | 'models' | 'traces' | 'data' | 'platform';
type Load = () => Promise<{ default: ComponentType<{ title: string }> }>;

export interface Page {
  path: string;
  /** The page's own file, asked for only when the page is opened. */
  page: Load;
  /** Permissions that show the page; all are needed. */
  needs: readonly string[];
  /** Products that must be on. Heimdall and Odin always are, and are not named. */
  products: readonly Product[];
  group: Group;
  /** The word under nav. */
  label: string;
  /** In the navigation and in the command menu. */
  listed: boolean;
}

// Each page that is built replaces this with its own file.
const notBuilt: Load = () => import('./pages/NotBuilt');

// What the pages of a group need; a page that needs more says so with `needing`.
const groupProducts: Record<Group, readonly Product[]> = {
  home: [],
  access: [],
  models: ['huginn'],
  traces: ['saga'],
  data: ['muninn'],
  platform: [],
};

const listed = (group: Group, path: string, label: string, ...needs: string[]): Page => ({
  path,
  page: notBuilt,
  needs,
  products: groupProducts[group],
  group,
  label,
  listed: true,
});
const within = (group: Group, path: string, label: string, ...needs: string[]): Page => ({
  ...listed(group, path, label, ...needs),
  listed: false,
});

const built = (row: Page, page: Load): Page => ({ ...row, page });
const needing = (row: Page, ...products: Product[]): Page => ({
  ...row,
  products: [...row.products, ...products],
});

export const isBuilt = (row: Page) => row.page !== notBuilt;
const members: Load = () => import('./pages/access/Members');
const keysPage: Load = () => import('./pages/access/Keys');
const signIn: Load = () => import('./pages/access/SignIn');
const usersPage: Load = () => import('./pages/access/Users');
const groupsPage: Load = () => import('./pages/access/Groups');
const clientsPage: Load = () => import('./pages/access/Clients');
const quality: Record<string, Load> = {
  scores: () => import('./pages/quality/Scores'),
  review: () => import('./pages/quality/Review'),
  prompts: () => import('./pages/quality/Prompts'),
  datasets: () => import('./pages/quality/Datasets'),
  experiments: () => import('./pages/quality/Experiments'),
  judges: () => import('./pages/quality/Judges'),
};
const platform: Record<string, Load> = {
  settings: () => import('./pages/platform/Settings'),
  resources: () => import('./pages/platform/Resources'),
  events: () => import('./pages/platform/Events'),
  webhooks: () => import('./pages/platform/Webhooks'),
  documents: () => import('./pages/platform/Documents'),
  mail: () => import('./pages/platform/Mail'),
  brand: () => import('./pages/platform/Brand'),
  portal: () => import('./pages/platform/Portal'),
};

const trace: Load = () => import('./pages/trace/Trace');

const live: Load = () => import('./pages/traces/Live');
const traceList: Load = () => import('./pages/traces/Traces');
const sessions: Load = () => import('./pages/traces/Sessions');

const providers: Load = () => import('./pages/models/Providers');
const models: Load = () => import('./pages/models/Models');
const names: Load = () => import('./pages/models/Names');
const rules: Load = () => import('./pages/models/Rules');
const guards: Load = () => import('./pages/models/Guards');
const ruleEditor: Load = () => import('./pages/models/RuleEditor');
const guardEditor: Load = () => import('./pages/models/GuardEditor');
const tryCall: Load = () => import('./pages/models/TryCall');
const ceilingEditor: Load = () => import('./pages/meter/CeilingEditor');
const overview: Load = () => import('./pages/home/Overview');
const start: Load = () => import('./pages/start/Start');
const health: Load = () => import('./pages/models/Health');
const alerts: Load = () => import('./pages/platform/Alerts');
const ceilings: Load = () => import('./pages/meter/Ceilings');
const usage: Load = () => import('./pages/meter/Usage');
const space: Load = () => import('./pages/data/Space');
const sharedPage: Load = () => import('./pages/data/Shared');

const users = 'heimdall.users.read';
const keys = 'heimdall.keys.read';
const config = 'heimdall.config.read';
const catalog = 'huginn.catalog.read';
const traces = 'saga.traces.read';
const spaces = 'muninn.spaces.read';
const shared = 'muninn.shared.read';
const settings = 'odin.settings.read';
const webhooks = 'odin.webhooks.read';

export const pages: Page[] = [
  built(listed('home', '/', 'overview', 'odin.alerts.read'), overview),
  built(needing(listed('home', '/start', 'start'), 'huginn'), start),
  built(listed('home', '/alerts', 'alerts', 'odin.alerts.read'), alerts),

  built(listed('access', '/users', 'users', users), usersPage),
  built(within('access', '/users/:id', 'users', users), usersPage),
  built(listed('access', '/groups', 'groups', users), groupsPage),
  built(within('access', '/groups/:id', 'groups', users), groupsPage),
  built(listed('access', '/members', 'members', 'heimdall.members.read'), members),
  built(listed('access', '/keys', 'keys', keys), keysPage),
  built(within('access', '/keys/:id', 'keys', keys), keysPage),
  built(listed('access', '/clients', 'clients', config), clientsPage),
  built(within('access', '/clients/:id', 'clients', config), clientsPage),
  built(listed('access', '/signin', 'signin', config), signIn),

  built(listed('models', '/providers', 'providers', catalog), providers),
  built(within('models', '/providers/:id', 'providers', catalog), providers),
  built(listed('models', '/models', 'models', catalog), models),
  built(within('models', '/models/:id', 'models', catalog), models),
  built(listed('models', '/names', 'names', catalog), names),
  built(within('models', '/names/:id', 'names', catalog), names),
  built(listed('models', '/rules', 'rules', catalog), rules),
  built(within('models', '/rules/new', 'rules', catalog, 'huginn.names.write'), ruleEditor),
  built(within('models', '/rules/:id', 'rules', catalog, 'huginn.names.write'), ruleEditor),
  built(listed('models', '/guards', 'guards', catalog), guards),
  built(within('models', '/guards/:id', 'guards', catalog), guards),
  built(within('models', '/guards/new', 'guards', catalog, 'huginn.guards.write'), guardEditor),
  built(
    within('models', '/guards/:id/edit', 'guards', catalog, 'huginn.guards.write'),
    guardEditor,
  ),
  // The server asks for all four, since the answer tells what each of their pages tells.
  built(
    listed(
      'models',
      '/try-call',
      'tryCall',
      catalog,
      'huginn.guards.write',
      'huginn.ceilings.read',
      'huginn.usage.read',
    ),
    tryCall,
  ),
  built(listed('models', '/ceilings', 'ceilings', 'huginn.ceilings.read'), ceilings),
  built(within('models', '/ceilings/new', 'ceilings', 'huginn.ceilings.write'), ceilingEditor),
  built(within('models', '/ceilings/:id', 'ceilings', 'huginn.ceilings.read'), ceilingEditor),
  built(listed('models', '/usage', 'usage', 'huginn.usage.read'), usage),
  built(listed('models', '/health', 'health', catalog), health),

  built(listed('traces', '/live', 'live', traces), live),
  built(listed('traces', '/traces', 'traces', traces), traceList),
  built(within('traces', '/traces/:id', 'traces', traces), trace),
  built(listed('traces', '/sessions', 'sessions', traces), sessions),
  built(within('traces', '/sessions/:id', 'sessions', traces), sessions),
  built(listed('traces', '/scores', 'scores', traces), quality['scores']!),
  built(listed('traces', '/review', 'review', traces), quality['review']!),
  built(within('traces', '/review/:queue', 'review', traces), quality['review']!),
  built(listed('traces', '/datasets', 'datasets', traces), quality['datasets']!),
  built(within('traces', '/datasets/:id', 'datasets', traces), quality['datasets']!),
  built(
    needing(listed('traces', '/experiments', 'experiments', traces), 'huginn'),
    quality['experiments']!,
  ),
  built(
    needing(within('traces', '/experiments/compare', 'experiments', traces), 'huginn'),
    quality['experiments']!,
  ),
  built(
    needing(within('traces', '/experiments/:id', 'experiments', traces), 'huginn'),
    quality['experiments']!,
  ),
  built(needing(listed('traces', '/judges', 'judges', traces), 'huginn'), quality['judges']!),
  built(listed('traces', '/prompts', 'prompts', traces), quality['prompts']!),
  built(within('traces', '/prompts/:name', 'prompts', traces), quality['prompts']!),
  built(
    needing(
      listed('traces', '/playground', 'playground', traces, 'huginn.route.override'),
      'huginn',
    ),
    () => import('./pages/playground/Playground'),
  ),
  listed('traces', '/capture', 'capture', 'saga.config.read'),

  built(listed('data', '/spaces', 'spaces', spaces), () => import('./pages/data/Spaces')),
  // Every role sees the numbers of a space; the page opens its files only with muninn.content.read.
  built(within('data', '/spaces/:user', 'spaces', spaces), space),
  built(listed('data', '/shared', 'shared', spaces, shared), sharedPage),
  built(within('data', '/shared/:id', 'shared', spaces, shared), sharedPage),
  built(listed('data', '/templates', 'templates', spaces), () => import('./pages/data/Templates')),
  built(
    within('data', '/templates/:id', 'templates', spaces),
    () => import('./pages/data/Template'),
  ),
  built(
    needing(listed('data', '/safe-design', 'safeDesign', spaces), 'draupnir'),
    () => import('./pages/data/SafeDesign'),
  ),
  listed('data', '/data-settings', 'dataSettings', settings),

  built(listed('platform', '/settings', 'settings', `${settings}:*`), platform['settings']!),
  built(
    within('platform', '/settings/:product', 'settings', `${settings}:*`),
    platform['settings']!,
  ),
  built(listed('platform', '/resources', 'resources', settings), platform['resources']!),
  built(
    listed('platform', '/documents', 'documents', 'odin.documents.write:*'),
    platform['documents']!,
  ),
  built(listed('platform', '/events', 'events', 'odin.events.read'), platform['events']!),
  built(listed('platform', '/webhooks', 'webhooks', webhooks), platform['webhooks']!),
  built(within('platform', '/webhooks/:id', 'webhooks', webhooks), platform['webhooks']!),
  built(listed('platform', '/mail', 'mail', settings), platform['mail']!),
  built(listed('platform', '/brand', 'brand', settings), platform['brand']!),
  built(
    needing(listed('platform', '/portal', 'portal', settings), 'draupnir'),
    platform['portal']!,
  ),
];

function Loaded({ load, title, reload }: { load: Load; title: string; reload: () => void }) {
  const [result, setResult] = useState<{ Page?: ComponentType<{ title: string }> }>();
  useEffect(() => {
    let wanted = true;
    load().then(
      (module) => wanted && setResult({ Page: module.default }),
      () => wanted && setResult({}),
    );
    return () => {
      wanted = false;
    };
  }, [load]);
  if (!result) return <PageComing />;
  // A browser may keep a failed import as failed, so trying again loads the console anew.
  if (!result.Page) return <LoadFailed onRetry={reload} />;
  return (
    <>
      <result.Page title={title} />
      <Arrived />
    </>
  );
}

/**
 * After a navigation the focus goes to the heading of the new page. A filter or a range that changes
 * only the question of the address leaves it at the control that was used.
 */
function Arrived() {
  const { pathname, key } = useLocation();
  useEffect(() => {
    // The first page of a visit has the key "default": the skip link stays first there.
    if (key === 'default') return;
    // After the command menu has given the focus back.
    const later = setTimeout(() => {
      const heading = document.querySelector<HTMLElement>('main h1');
      heading?.setAttribute('tabindex', '-1');
      heading?.focus();
    });
    return () => clearTimeout(later);
    // Only a new path is a new page, so a new key alone does nothing.
  }, [pathname]);
  return null;
}

function Titled({ title }: { title: string }) {
  const { t } = useTranslation();
  const name = useBrandName();
  useEffect(() => {
    document.title = t('common.title', { page: title, name });
  }, [t, title, name]);
  return null;
}

function Shown({ row, reload }: { row: Page; reload: () => void }) {
  const { t } = useTranslation();
  const member = useMember();
  // Before the role is asked: nothing of a page whose product is off is loaded or requested.
  if (!row.products.every(member.isOn)) return <Unknown notInstalled />;
  const allowed = row.needs.every((permission) => member.can(permission));
  // The console opens at its first page. A manager who may not read that one begins at the first they may.
  const first =
    !allowed && row.path === '/'
      ? navigation(member.can, member.isOn)[0]?.places[0]?.tabs[0]?.to
      : undefined;
  if (first) return <Navigate to={first} replace />;
  const title = allowed ? t(`nav.${row.label}`) : t('page.noPermission.title');
  return (
    <>
      <Titled title={title} />
      {allowed ? (
        <Loaded key={row.path} load={row.page} title={title} reload={reload} />
      ) : (
        <>
          <NoPermission role={leastRole(row.needs)} />
          <Arrived />
        </>
      )}
    </>
  );
}

function Unknown({ notInstalled = false }: { notInstalled?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <Titled title={t('page.notFound.title')} />
      <NotFound notInstalled={notInstalled} />
      <Arrived />
    </>
  );
}

export function AppRoutes({ reload }: { reload: () => void }) {
  useKeptFocus();
  return (
    <Routes>
      {pages.map((row) => (
        <Route key={row.path} path={row.path} element={<Shown row={row} reload={reload} />} />
      ))}
      <Route path="*" element={<Unknown />} />
    </Routes>
  );
}
