// The pages of access and of the platform in Chromium, at 320 px and wide: nothing is cut off, and
// every control is reached and used by keyboard alone. SHOTS names a folder for pictures.
import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

const long = 'a'.repeat(64);
const at = '2026-12-01T10:00:00Z';
const user = {
  id: 'usr_9',
  email: `${long}@${long}.${long}.${long.slice(0, 46)}.example.test`,
  email_verified: true,
  display_name: `Ada ${long}`,
  locale: null,
  status: 'active',
  role: 'developer',
  groups: ['grp_1'],
  attributes: { team: long },
  sign_in: { password: false, passkeys: 0, providers: [], totp: false },
  created_at: at,
  last_signin_at: at,
  version: 1,
};
const key = {
  id: 'key_1',
  name: `quarterly_report_${long}.final.xlsx`,
  hint: 'ok_…1234',
  owner: 'usr_9',
  scopes: ['models:invoke'],
  created_at: at,
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
};
const none = { min: null, max: null, allowed: null, format: null, max_items: null };
const setting = (name: string, type: string, value: unknown) => ({
  name,
  product: name.split('.')[0],
  type,
  value,
  default: value,
  limits: none,
  write_role: 'admin',
  locked: false,
  is_set: false,
  version: 1,
  updated_by: null,
  updated_at: null,
});

const answers: Record<string, unknown> = {
  '/odin/v1/install': { state: 'installed', version: '1' },
  '/odin/v1/brand': { name: 'Made up', logo_url: '' },
  '/odin/v1/alerts': {
    alerts: [
      {
        id: 'alt_1',
        key: 'huginn.route.unhealthy.rte_01arz3ndektsv4rrffq69g5fav',
        product: 'huginn',
        severity: 'warning',
        state: 'open',
        first_at: at,
        last_at: at,
        count: 3,
        data: {},
        acknowledged_by: null,
      },
    ],
    next_cursor: null,
  },
  '/odin/v1/portal': {},
  '/odin/v1/settings': {
    settings: [
      setting('odin.events.keep_days', 'number', 400),
      setting('odin.brand.name', 'text', 'Odin'),
      setting('odin.brand.logo_url', 'text', ''),
      setting('odin.brand.color', 'text', ''),
      setting('odin.portal.home', 'text', long),
      setting('heimdall.signin.password.enabled', 'bool', true),
      setting('heimdall.signin.email_code.enabled', 'bool', false),
      setting('heimdall.signin.require_verified_email', 'bool', false),
      setting('heimdall.registration.policy', 'text', 'open'),
      setting('heimdall.token.attribute_names', 'list', [long]),
    ],
  },
  '/odin/v1/settings/heimdall.members.roles': {
    key: 'heimdall.members.roles',
    value: ['admin', 'viewer', 'end-user'],
    default: ['admin', 'viewer', 'end-user'],
    changed: false,
  },
  '/odin/v1/resources': {
    resources: [{ name: 'mail', kind: 'setting', fields: {}, status: 'ok', last_test: null }],
  },
  '/odin/v1/events': { events: [], next_cursor: null },
  '/odin/v1/webhooks': {
    webhooks: [
      {
        id: 'whk_1',
        url: `https://hooks.example.test/${long}`,
        url_shortened: false,
        types: ['heimdall.user.'],
        enabled: true,
        may_reach_inside: true,
        failing_since: null,
        version: 1,
        created_by: 'usr_1',
        created_at: at,
      },
    ],
  },
  '/odin/v1/webhooks/whk_1/deliveries': { deliveries: [], next_cursor: null },
  '/heimdall/v1/users': { users: [user], next_cursor: null },
  '/heimdall/v1/users/usr_9': user,
  // The member who looks: the name below the column is read, a renewal brings none.
  '/heimdall/v1/users/usr_1': { ...user, id: 'usr_1' },
  '/heimdall/v1/users/usr_9/sessions': { sessions: [] },
  '/heimdall/v1/users/usr_9/keys': { keys: [key] },
  '/heimdall/v1/user-attributes': { attributes: [] },
  '/heimdall/v1/groups': {
    groups: [{ id: 'grp_1', name: `Ops ${long}`, members: 1, created_at: at }],
  },
  '/muninn/v1/admin/shared': {
    spaces: [
      {
        id: 'spc_1',
        name: `Handbook ${long}`,
        read: ['grp_1'],
        write: ['grp_1'],
        description: '',
        created_at: at,
        updated_at: at,
      },
    ],
  },
  '/heimdall/v1/members': {
    members: [{ user, role: 'developer', added_by: 'usr_1', added_at: at }],
    next_cursor: null,
  },
  '/heimdall/v1/members/usr_9/keys': {
    keys: [
      { key, acts_for_users: true },
      {
        key: { ...key, id: 'key_2', name: 'deploy', scopes: ['heimdall.members.write'] },
        acts_for_users: false,
      },
    ],
  },
  '/heimdall/v1/invites': { invites: [], next_cursor: null },
  '/heimdall/v1/keys': { keys: [key], next_cursor: null },
  '/heimdall/v1/clients': {
    clients: [
      {
        id: 'cli_1',
        name: `App ${long}`,
        kind: 'confidential',
        redirect_uris: [`https://app.example.test/${long}`],
        logout_uris: [],
        allowed_origins: [],
        first_party: false,
        tool: false,
        direct_signin: false,
        scopes: ['openid', 'huginn.call', `muninn.${long}`],
        enabled: true,
        version: 1,
      },
    ],
  },
  '/heimdall/v1/providers': {
    providers: [
      {
        id: 'idp_1',
        kind: 'oidc',
        name: `Work ${long}`,
        issuer: `https://id.example.test/${long}`,
        client_id: long,
        scopes: 'openid',
        allowed_domains: [],
        join_verified_email: false,
        enabled: true,
        version: 1,
      },
    ],
  },
  '/huginn/v1/ceilings': {
    ceilings: [
      {
        id: 'cei_1',
        subject_kind: 'group',
        subject_id: 'grp_1',
        window: 'month',
        limit_credits: 40_000_000,
        warn_percent: 80,
        enabled: true,
        version: 1,
        raised_credits: null,
        raised_until: null,
      },
    ],
  },
  '/huginn/v1/ceilings/cei_1/spending': {
    ceiling: { id: 'cei_1' },
    starts_at: '2026-12-01T00:00:00Z',
    resets_at: '2027-01-01T00:00:00Z',
    spending: {
      credits: 34_000_000,
      refused: 39,
      by_user: { top: [{ id: 'usr_9', credits: 31_000_000 }], other_credits: 3_000_000 },
      by_key: { top: [{ id: 'key_1', credits: 34_000_000 }], other_credits: 0 },
      by_name: { top: [{ id: long, credits: 34_000_000 }], other_credits: 0 },
    },
  },
  '/huginn/v1/ceilings/state': {
    cells: [
      {
        ceiling: 'cei_1',
        window: 'month',
        start: '2026-12-01',
        starts_at: '2026-12-01T00:00:00Z',
        resets_at: '2027-01-01T00:00:00Z',
        raised_until: null,
        settled: 34_000_000,
        held: 1_000_000,
        limit_credits: 40_000_000,
      },
    ],
  },
  '/huginn/v1/usage': {
    rows: [{ name: long, user: 'usr_9', key: 'key_1', calls: 1204, credits: 39_700_000 }],
    totals: {},
    behind_seconds: 0,
  },
  '/huginn/v1/admin/names': {
    names: [
      {
        id: 'nam_1',
        name: long,
        policy: 'split',
        visible_to: 'all',
        cache_enabled: false,
        cache_ttl_seconds: 3600,
        cache_scope: 'user',
        weights_version: 1,
        enabled: true,
        version: 1,
        models: [
          { model: 'mdl_1', priority: 1, weight: 60 },
          { model: 'mdl_2', priority: 2, weight: 40 },
        ],
      },
    ],
    next_cursor: null,
  },
  '/huginn/v1/admin/models': {
    models: ['mdl_1', 'mdl_2'].map((id) => ({
      id,
      slug: `${id}-${long}`,
      doors: ['openai_chat'],
      context_tokens: 1000,
      output_tokens: 100,
      policy: 'split',
      retries: 1,
      weights_version: 1,
      enabled: true,
      version: 1,
    })),
    next_cursor: null,
  },
  '/huginn/v1/admin/routes': {
    routes: [1, 2].map((n) => ({
      id: `rte_${n}`,
      model_id: 'mdl_1',
      provider_id: 'prv_1',
      upstream_model: `${long}-${n}`,
      priority: n,
      weight: 50,
      enabled: true,
      version: 1,
    })),
    next_cursor: null,
  },
  '/huginn/v1/admin/providers': {
    providers: [
      {
        id: 'prv_1',
        driver: 'openai',
        name: `Provider ${long}`,
        base_url: `https://api.example.test/${long}`,
        has_secret: true,
        options: {},
        rpm: null,
        tpm: null,
        budget_credits: null,
        budget_window: null,
        enabled: true,
        version: 1,
      },
    ],
    next_cursor: null,
  },
  '/huginn/v1/admin/drivers': { drivers: [] },
  '/huginn/v1/admin/health': {
    routes: [
      {
        route: 'rte_1',
        model: 'mdl_1',
        provider: 'prv_1',
        state: 'open',
        open_until: '2999-01-01T00:00:00Z',
        ttfb_ms: 120,
        total_ms: 900,
        ok_10m: 30,
        fail_10m: 10,
      },
      {
        route: 'rte_2',
        model: 'mdl_1',
        provider: 'prv_1',
        state: 'closed',
        open_until: null,
        ttfb_ms: null,
        total_ms: null,
        ok_10m: null,
        fail_10m: null,
      },
    ],
  },
  '/huginn/v1/admin/prices': { prices: [], next_cursor: null },
  '/huginn/v1/admin/rules': {
    rules: [
      {
        id: 'rul_1',
        position: 10,
        title: `Rule ${long}`,
        when: [{ field: `tag.${'a'.repeat(32)}`, op: 'in', value: [long, long] }],
        then: { use_name: long, use_policy: 'cheapest' },
        enabled: true,
        version: 1,
      },
      {
        id: 'rul_2',
        position: 20,
        title: 'Newer',
        when: [{ field: long, op: 'eq', value: long }],
        then: { refuse: 'no' },
        enabled: false,
        version: 1,
      },
    ],
    next_cursor: null,
  },
  '/huginn/v1/admin/guards': {
    guards: [
      {
        id: 'grd_1',
        position: 10,
        title: `Guard ${long}`,
        kind: 'pattern',
        stage: 'output',
        action: 'mask',
        config: { detectors: [{ detector: 'email' }, { detector: 'words', words: [long] }] },
        stream_mode: 'chunk',
        names: ['nam_1'],
        on_error: 'refuse',
        enabled: true,
        version: 1,
      },
    ],
    next_cursor: null,
  },
};

// `opens` is a button that opens a form or a dialog; it is pressed by keyboard.
// `form` is one that opens in the page, not over it.
const pages: { path: string; opens?: string; form?: boolean }[] = [
  { path: '/users', opens: 'Make an account' },
  { path: '/users/usr_9', opens: 'Take access away' },
  { path: '/groups' },
  { path: '/groups/grp_1', opens: 'Delete group' },
  { path: '/members', opens: 'Remove' },
  { path: '/keys' },
  { path: '/clients', opens: 'Register application' },
  { path: '/clients/cli_1', opens: 'New secret' },
  { path: '/clients/cli_1', opens: 'Edit' },
  { path: '/signin', opens: 'Delete provider' },
  { path: '/settings' },
  { path: '/settings/odin' },
  { path: '/resources' },
  { path: '/events' },
  { path: '/webhooks' },
  { path: '/webhooks/whk_1' },
  { path: '/mail' },
  { path: '/brand' },
  { path: '/portal' },
  { path: '/rules' },
  { path: '/rules/new' },
  { path: '/rules/rul_1' },
  { path: '/guards' },
  { path: '/guards/new' },
  { path: '/guards/grd_1' },
  { path: '/guards/grd_1/edit' },
  { path: '/ceilings/new' },
  { path: '/ceilings/cei_1' },
  { path: '/models/mdl_1' },
  { path: '/names/nam_1' },
  { path: '/alerts' },
  { path: '/health' },
  { path: '/providers/prv_1' },
];

/** The pages that are looked at from right to left too. */
const mirrored = [
  '/rules',
  '/rules/rul_1',
  '/guards',
  '/guards/grd_1',
  '/guards/grd_1/edit',
  '/ceilings/cei_1',
  '/models/mdl_1',
  '/names/nam_1',
  '/alerts',
  '/health',
  '/providers/prv_1',
];

/** What reaches past the window and cannot be scrolled to inside its own box. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const scrolls = (element: Element): boolean => {
      for (let up = element.parentElement; up && up.tagName !== 'MAIN'; up = up.parentElement) {
        const { overflowX } = getComputedStyle(up);
        if (overflowX === 'auto' || overflowX === 'scroll') {
          // A box that scrolls what is too wide is fine only if the box itself fits.
          if (up.getBoundingClientRect().right <= window.innerWidth + 1) return true;
        }
      }
      return false;
    };
    return [...document.querySelectorAll('body *')]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 1 && box.right > window.innerWidth + 1 && !scrolls(element);
      })
      .slice(0, 3)
      .map((element) => element.outerHTML.slice(0, 160));
  });

/** Column headings broken inside a word: more lines than words, so letters stand on their own. */
const squeezed = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('th span')]
      .filter((text) => text.getClientRects().length > text.textContent.split(/[\s-]+/).length)
      .map((text) => text.textContent),
  );

/** Cells whose long value was given a narrow column. */
const thin = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('td')]
      .filter((cell) => cell.textContent.length > 40 && cell.getBoundingClientRect().width < 160)
      .map((cell) => cell.textContent.slice(0, 60)),
  );

/** The controls that Tab never reaches. */
async function unreached(page: Page) {
  const total = await page.evaluate(() => {
    const controls = [
      ...document.querySelectorAll<HTMLElement>('a[href], button, input, textarea, select'),
    ].filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        element.checkVisibility({ visibilityProperty: true }),
    );
    for (const control of controls) control.dataset['reach'] = 'no';
    for (const one of document.querySelectorAll<HTMLElement>('[data-first]')) {
      delete one.dataset['first'];
    }
    (document.activeElement as HTMLElement | null)?.blur();
    return document.querySelectorAll('*').length;
  });
  // It ends when all are reached, or when Tab is back where it began: more presses reach nothing
  // new, and on a busy machine they ran the test out of time instead of naming the control.
  for (let i = 0; i < Math.min(total, 250); i++) {
    await page.keyboard.press('Tab');
    const done = await page.evaluate((first) => {
      const at = document.activeElement as HTMLElement;
      if (first && at !== document.body) at.dataset['first'] = 'yes';
      else if (at.dataset['first']) return true;
      at.dataset['reach'] = 'yes';
      return document.querySelectorAll('[data-reach="no"]').length === 0;
    }, i === 0);
    if (done) break;
  }
  return page
    .locator('[data-reach="no"]')
    .evaluateAll((all) => all.map((element) => element.outerHTML.slice(0, 160)));
}

for (const width of [320, 1280]) {
  for (const { path, opens, form } of pages) {
    const which = opens ? `${path} (${opens})` : path;
    test(`${which} at ${width} px, by keyboard`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const unanswered = await signIn(page, console_.origin, 'owner', answers);
      const faults: string[] = [];
      page.on('pageerror', (error) => faults.push(error.message));
      await page.goto(`${console_.origin}/console${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      // The page is looked at once it has drawn what it read: a quiet network does not say so.
      if (opens) await expect(page.getByRole('button', { name: opens }).first()).toBeVisible();
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
      const shots = process.env['SHOTS'];
      const name = `${path.slice(1).replaceAll('/', '-')}-${opens?.split(' ')[0] ?? 'page'}-${width}`;
      if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

      expect(await cutOff(page)).toEqual([]);
      expect(await squeezed(page)).toEqual([]);
      expect(await thin(page)).toEqual([]);
      expect(await unreached(page)).toEqual([]);
      if (opens && form) {
        await page.getByRole('button', { name: opens }).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('checkbox', { name: /Call AI models/ })).toBeVisible();
        if (shots) await page.screenshot({ path: `${shots}/${name}-open.png`, fullPage: true });
        expect(await cutOff(page)).toEqual([]);
        expect(await unreached(page)).toEqual([]);
      } else if (opens) {
        const button = page.getByRole('button', { name: opens }).first();
        await button.focus();
        await page.keyboard.press('Enter');
        const dialog = page.locator('[role="dialog"], [role="alertdialog"]');
        await expect(dialog).toBeVisible();
        // What is looked at is the dialog with what it had to read.
        await expect(dialog.getByRole('status')).toHaveCount(0);
        if (path.startsWith('/users/') || path === '/members') {
          await expect(
            dialog.getByRole('checkbox', { name: /can change who has access/ }),
          ).toBeChecked();
        }
        await page.waitForLoadState('networkidle');
        if (shots) await page.screenshot({ path: `${shots}/${name}-open.png` });
        expect(await cutOff(page)).toEqual([]);
        // Tab stays in the dialog.
        for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
        expect(await dialog.evaluate((box) => box.contains(document.activeElement))).toBe(true);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      }
      expect(unanswered).toEqual([]);
      expect(faults).toEqual([]);
    });
  }
}

const banner = {
  '/odin/v1/alerts': {
    alerts: [{ id: 'alt_1', kind: 'huginn.meter.rebuilding', severity: 'critical', state: 'open' }],
    next_cursor: null,
  },
};

for (const width of [320, 1280]) {
  for (const path of mirrored) {
    test(`${path} at ${width} px, right to left`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, console_.origin, 'owner', answers);
      await page.goto(`${console_.origin}/console${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => (document.documentElement.dir = 'rtl'));
      const shots = process.env['SHOTS'];
      const name = `${path.slice(1).replaceAll('/', '-')}-rtl-${width}`;
      if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
      expect(await cutOff(page)).toEqual([]);
    });
  }
}

test('at 320 px the navigation is a closed menu over the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await signIn(page, console_.origin, 'owner', { ...answers, ...banner });
  await page.goto(`${console_.origin}/console/users`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav).toBeHidden();
  const button = page.getByRole('button', { name: 'All', exact: true });
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  const alert = page.getByRole('alert').first();
  await expect(alert).toBeVisible();
  // The page starts near the top, not under a list of every page.
  expect((await page.getByRole('heading', { level: 1 }).boundingBox())!.y).toBeLessThan(400);

  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('dialog', { name: 'All' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
  const shots = process.env['SHOTS'];
  if (shots) await page.screenshot({ path: `${shots}/menu-320.png` });
  expect(await cutOff(page)).toEqual([]);
  // What is behind is neither named nor reached.
  await expect(page.getByRole('button', { name: 'Make an account' })).toHaveCount(0);
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press('Tab');
    expect(await menu.evaluate((box) => box.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await menu.getByRole('link', { name: 'Keys and apps' }).focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Keys' })).toBeVisible();

  // A window that becomes wide closes it.
  await button.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(menu).toBeHidden();
  await expect(button).toBeHidden();
  await expect(nav).toBeVisible();
});

for (const width of [320, 1280]) {
  test(`the jump to the content works at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, console_.origin, 'owner', answers);
    await page.goto(`${console_.origin}/console/users`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    expect(new URL(page.url()).hash).toBe('');
  });

  for (const [name, role, state] of [
    ['installer', 'owner', 'fresh'],
    ['not-a-member', '', 'installed'],
  ] as const) {
    test(`${name} at ${width} px has no menu and nothing is cut off`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await signIn(page, console_.origin, role, {
        ...answers,
        '/odin/v1/install': { state, version: '1', steps: [] },
      });
      await page.goto(`${console_.origin}/console/`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const shots = process.env['SHOTS'];
      if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
      await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveCount(0);
      expect(await cutOff(page)).toEqual([]);
    });
  }
}
