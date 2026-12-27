// The views of people, keys, models, rules, spending and settings. See views.ts.
import { expect, type Locator, type Page } from '@playwright/test';

import type { View } from './views';

const dialog = '[role="dialog"], [role="alertdialog"]';

const press = async (page: Page, name: string | RegExp, within?: Locator) => {
  await (within ?? page)
    .getByRole('button', { name, exact: typeof name === 'string' })
    .first()
    .click();
};
const shows = async (page: Page) => {
  await expect(page.locator(dialog).last()).toBeVisible();
};
const inDialog = (name: string | RegExp) => async (page: Page) => {
  await press(page, name);
  await shows(page);
};
const chooses = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('tab', { name }).first().click();
};
/** The write of one address gets an answer of its own; reading it stays as it was. */
const written = (page: Page, path: string, json: unknown) =>
  page.route(
    (url) => url.pathname === path,
    (one) => (one.request().method() === 'GET' ? one.fallback() : one.fulfill({ json })),
  );
const asMenu = async (page: Page, name: RegExp) => {
  await press(page, name);
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await shows(page);
};

const invite = {
  id: 'inv_1',
  email: 'sanne.de.wit@northwind.example',
  role: 'developer',
  invited_by: 'usr_1',
  created_at: '2026-12-23T09:00:00Z',
  expires_at: '2026-12-30T09:00:00Z',
};

export const viewsD2: View[] = [
  {
    no: 'C109',
    name: 'provider-tested',
    path: '/providers/prv_1',
    opens: async (page: Page) => {
      await written(page, '/huginn/v1/admin/providers/prv_1/test', {
        ok: false,
        status: 401,
        duration_ms: 840,
        message: 'The key is not accepted.',
      });
      await page.getByRole('button', { name: 'Test', exact: true }).click();
      await expect(page.getByText('The key is not accepted.')).toBeVisible();
    },
  },
  {
    no: 'C110',
    name: 'raise-for-a-time',
    path: '/ceilings/cei_1',
    opens: async (page: Page) => {
      await page.getByRole('textbox', { name: 'New limit' }).fill('60');
      await expect(page.getByRole('button', { name: /^Raise to/ })).toBeVisible();
    },
  },
  {
    no: 'C134',
    name: 'new-key',
    path: '/keys',
    opens: async (page: Page) => {
      await written(page, '/heimdall/v1/keys', {
        key: { id: 'key_9', name: 'nightly report' },
        secret: 'odk_made-up-not-a-key-0000000000000000',
      });
      await inDialog('Make a key')(page);
      await page.locator(dialog).getByRole('textbox').first().fill('nightly report');
      await page.locator(dialog).locator('button[type="submit"]').click();
      await expect(page.getByText('odk_made-up-not-a-key-0000000000000000')).toBeVisible();
    },
  },
  {
    no: 'C136',
    name: 'change-the-role',
    path: '/members',
    opens: async (page: Page) => {
      await page
        .getByRole('combobox', { name: /^Role of/ })
        .first()
        .click();
      await page.getByRole('option', { name: 'Admin' }).click();
      await shows(page);
    },
  },
  {
    no: 'C137',
    name: 'withdraw-an-invitation',
    path: '/members',
    with: { '/heimdall/v1/invites': { invites: [invite], next_cursor: null } },
    opens: inDialog(/^Withdraw/),
  },
  {
    no: 'C142',
    name: 'delete-an-application',
    path: '/clients/cli_1',
    opens: inDialog('Delete application'),
  },
  {
    no: 'C143',
    name: 'delete-a-sign-in-provider',
    path: '/signin',
    opens: inDialog('Delete provider'),
  },
  {
    no: 'C145',
    name: 'revoke-a-key-of-a-user',
    path: '/users/usr_9',
    opens: async (page: Page) => {
      await chooses('Keys')(page);
      await inDialog(/^Revoke/)(page);
    },
  },
  {
    no: 'C148',
    name: 'secret-of-a-webhook',
    path: '/webhooks',
    opens: async (page: Page) => {
      await written(page, '/odin/v1/webhooks', {
        id: 'whk_2',
        secret: 'whs_made-up-not-a-secret-000000000000',
      });
      const address = page.getByRole('textbox').first();
      await address.fill('https://hooks.example.test/more');
      const types = page.locator('form').first().getByRole('textbox').nth(1);
      await types.fill('heimdall.user.');
      await types.press('Enter');
      await page.locator('form button[type="submit"]').first().click();
      await shows(page);
    },
  },
  {
    no: 'C149',
    name: 'new-secret-of-a-webhook',
    path: '/webhooks/whk_1',
    opens: inDialog('New secret'),
  },
  {
    no: 'C155',
    name: 'route-form',
    path: '/models/mdl_1',
    opens: inDialog('Add route'),
  },
  {
    no: 'C157',
    name: 'new-price',
    path: '/models/mdl_1',
    opens: inDialog('New price'),
  },
  {
    no: 'C158',
    name: 'rate-limit-form',
    path: '/ceilings?tab=limits',
    opens: inDialog('Add rate limit'),
  },
  {
    no: 'C159',
    name: 'delete-a-provider',
    path: '/providers/prv_1',
    opens: inDialog(/^Delete/),
  },
  { no: 'C160', name: 'delete-a-model', path: '/models/mdl_1', opens: inDialog(/^Delete large$/) },
  { no: 'C161', name: 'delete-a-route', path: '/models/mdl_1', opens: inDialog(/^Delete large-1/) },
  { no: 'C162', name: 'delete-a-name', path: '/names/nam_1', opens: inDialog(/^Delete/) },
  {
    no: 'C164',
    name: 'delete-a-rule',
    path: '/rules',
    opens: (page: Page) => asMenu(page, /Support uses/),
  },
  {
    no: 'C165',
    name: 'delete-a-guard',
    path: '/guards',
    opens: (page: Page) => asMenu(page, /Addresses of customers/),
  },
  { no: 'C166', name: 'delete-a-ceiling', path: '/ceilings', opens: inDialog(/^Delete/) },
  {
    no: 'C167',
    name: 'delete-a-rate-limit',
    path: '/ceilings?tab=limits',
    opens: inDialog(/^Delete/),
  },
];
