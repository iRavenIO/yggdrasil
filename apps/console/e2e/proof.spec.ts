// A write that wants a proof of who is here, in Chromium: a real window, its own storage, and the
// callback that hands the sign-in back. Everything is invented. SHOTS names a folder for pictures.
import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = (claims: object) => `${part({ alg: 'ES256' })}.${part(claims)}.sig`;
const keep = {
  name: 'odin.events.keep_days',
  product: 'odin',
  type: 'number',
  value: 500,
  default: 500,
  limits: { min: 30, max: 3650, allowed: null, format: null, max_items: null },
  write_role: 'admin',
  locked: false,
  is_set: false,
  version: 3,
  updated_by: null,
  updated_at: null,
};

async function begin(page: Page, context: BrowserContext, ways: string[]) {
  const { origin } = console_;
  await signIn(page, origin, 'admin', {
    '/odin/v1/settings': { settings: [keep] },
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/heimdall/v1/me': { id: 'usr_1', email: 'ada@example.com' },
    '/heimdall/v1/me/proof': { proven_at: null, ways },
  });
  const seen = { writes: [] as string[], exchanged: 0, nonce: '', sub: 'usr_1' };
  await context.route('**/heimdall/token', async (route) => {
    const form = new URLSearchParams(route.request().postData() ?? '');
    if (form.get('grant_type') !== 'authorization_code') return route.fallback();
    seen.exchanged++;
    const id = {
      iss: `${origin}/heimdall`,
      sub: seen.sub,
      aud: 'cli_yggdrasil',
      nonce: seen.nonce,
    };
    return route.fulfill({
      json: {
        access_token: jwt({ sub: seen.sub, role: 'admin', proven: true }),
        id_token: jwt({ ...id, iat: 1, exp: 4102444800 }),
        token_type: 'Bearer',
        expires_in: 600,
        refresh_token: 'after',
      },
    });
  });
  await context.route('**/heimdall/revoke', (route) => route.fulfill({ status: 200, body: '' }));
  await context.route('**/heimdall/authorize?*', (route) => {
    seen.nonce = new URL(route.request().url()).searchParams.get('nonce') ?? '';
    return route.fulfill({ contentType: 'text/html', body: '<h1>Heimdall</h1>' });
  });
  await context.route('**/odin/v1/settings/*', (route) => {
    const token = route.request().headers()['authorization'] ?? '';
    const isProven = Buffer.from(token.split('.')[1] ?? '', 'base64url')
      .toString()
      .includes('"proven":true');
    seen.writes.push(route.request().postData() ?? '');
    return isProven
      ? route.fulfill({ json: keep })
      : route.fulfill({
          status: 403,
          json: {
            error: { code: 'forbidden', message: 'x', details: { reason: 'sign_in_again' } },
          },
        });
  });
  await page.goto(`${origin}/console/settings`);
  await page.getByRole('spinbutton').fill('90');
  await page.getByRole('spinbutton').blur();
  await page.getByRole('button', { name: /^Save/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Confirm that it is you' });
  await expect(dialog).toBeVisible();
  return { seen, dialog, origin };
}

async function openWindow(page: Page, dialog: ReturnType<Page['getByRole']>) {
  const opening = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: 'Sign in again in a new window' }).click();
  const popup = await opening;
  await popup.waitForURL('**/heimdall/authorize?*');
  return popup;
}
const callbackOf = (popup: Page) =>
  `/console/callback?code=c&state=${new URL(popup.url()).searchParams.get('state')}`;

test('the window hands the sign-in back, closes, and the change is sent', async ({
  page,
  context,
}) => {
  const { seen, dialog, origin } = await begin(page, context, ['passkey', 'link_by_command']);
  const popup = await openWindow(page, dialog);
  expect(new URL(popup.url()).searchParams.get('prompt')).toBe('login');
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  const closed = popup.waitForEvent('close');
  // The window goes by itself, so it may be closed before the address is said to be reached.
  await popup.goto(origin + callbackOf(popup)).catch(() => {});
  await closed;
  await expect(dialog).toBeHidden();
  await expect.poll(() => seen.writes).toEqual(Array(2).fill('{"value":90,"if_version":3}'));
  expect(seen.exchanged).toBe(1);
  expect(await page.evaluate(() => window.sessionStorage.getItem('odin.refresh'))).toBe('after');
});

test('another person in the window changes nothing here', async ({ page, context }) => {
  const { seen, dialog, origin } = await begin(page, context, ['passkey', 'link_by_command']);
  const popup = await openWindow(page, dialog);
  seen.sub = 'usr_2';
  await popup.goto(origin + callbackOf(popup)).catch(() => {});
  await expect(dialog.getByRole('alert')).toContainText('Someone else signed in');
  expect(seen.writes).toHaveLength(1);
  expect(await page.evaluate(() => window.sessionStorage.getItem('odin.refresh'))).toBe('made-up');
});

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [320, 1280]) {
    test(`the dialog, ${scheme}, ${width} px`, async ({ page, context }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
      const { dialog } = await begin(page, context, ['password', 'code', 'passkey']);
      await expect(dialog.getByLabel('Password', { exact: true }).last()).toBeVisible();
      await expect(dialog.getByText('ada@example.com')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const shots = process.env['SHOTS'];
      if (shots)
        await page.screenshot({
          path: `${shots}/proof-${scheme}-${width}.png`,
          animations: 'disabled',
        });
    });
  }
}

for (const width of [320, 1280]) {
  test(`the dialog over another one at ${width} px keeps what was typed there`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
    const { origin } = console_;
    await signIn(page, origin, 'owner', {
      '/odin/v1/install': { state: 'installed', version: '1' },
      '/odin/v1/alerts': { alerts: [], next_cursor: null },
      '/heimdall/v1/me': { id: 'usr_1', email: 'ada@example.com' },
      '/heimdall/v1/members': { members: [], next_cursor: null },
    });
    let proven = false;
    const bodies: string[] = [];
    await page.context().route('**/heimdall/v1/me/proof', (route) => {
      if (route.request().method() === 'GET')
        return route.fulfill({ json: { proven_at: null, ways: ['password'] } });
      proven = true;
      return route.fulfill({ status: 204, body: '' });
    });
    await page.context().route('**/heimdall/v1/invites', (route) => {
      if (route.request().method() === 'GET')
        return route.fulfill({ json: { invites: [], next_cursor: null } });
      bodies.push(route.request().postData() ?? '');
      return proven
        ? route.fulfill({ status: 201, json: {} })
        : route.fulfill({
            status: 403,
            json: {
              error: { code: 'forbidden', message: 'x', details: { reason: 'sign_in_again' } },
            },
          });
    });
    await page.goto(`${origin}/console/members`);
    await page.getByRole('button', { name: 'Invite', exact: true }).first().click();
    const under = page.getByRole('dialog', { name: 'Invite' });
    const address = under.getByRole('textbox', { name: 'Address' });
    await address.fill('new@example.com');
    await under.getByRole('button', { name: 'Send invitation' }).click();

    const asks = page.getByRole('dialog', { name: 'Confirm that it is you' });
    const password = asks.getByLabel('Password', { exact: true });
    await expect(password).toBeFocused();
    // Escape could throw a change away by mistake, so it closes neither of the two.
    await page.keyboard.press('Escape');
    await expect(asks).toBeVisible();
    await asks.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Enter');
    await expect(asks).toBeHidden();
    await expect(address).toHaveValue('new@example.com');
    expect(await under.evaluate((one) => one.contains(document.activeElement))).toBe(true);

    await under.getByRole('button', { name: 'Send invitation' }).click();
    await expect(password).toBeFocused();
    // Nothing lies over it: the keys and the pointer reach it.
    await password.click();
    await page.keyboard.type('correct horse');
    await page.keyboard.press('Enter');
    await expect(asks).toBeHidden();
    await expect(under).toBeHidden();
    expect(bodies).toEqual(Array(3).fill('{"email":"new@example.com"}'));
  });
}
