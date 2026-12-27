// What would happen to a whole call, in Chromium: by keyboard, at 320 px and wide, light, dark and from
// right to left. Every name and answer is invented. SHOTS names a folder for pictures.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { expect, test, type Page } from '@playwright/test';

import { serveConsole, signIn } from './signed-in';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' });

const order = [
  'access',
  'read',
  'limits',
  'rules',
  'wishes',
  'name',
  'guards',
  'cache',
  'chain',
  'ceilings',
  'request',
];
const long = 'a_very_long_name_without_any_space_in_it_that_somebody_gave_to_it_once';
const full = {
  version: 7,
  outcome: 'unknown',
  error: {
    status: 429,
    code: 'ceiling_reached',
    message: 'no',
    details: { subject_kind: 'user', window: 'day', resets_at: '2026-12-25T00:00:00Z' },
  },
  depends_on: ['model_guard', 'cache', 'draw'],
  steps: order
    .slice(0, 10)
    .map((step) => ({ step, result: step === 'ceilings' ? 'refused' : 'passed' })),
  estimate: { input_tokens: 1200, output_tokens: 4096, answers: 1 },
  limits: [{ subject_kind: 'user', rpm: 60, tpm: 100000, concurrent: 4, stops: null }],
  rules: [
    { rule: 'rul_1', matched: false, failed_condition: 0 },
    { rule: 'rul_2', matched: true },
  ],
  rule: { id: 'rul_2', then: { use_name: long, use_policy: 'fastest' } },
  name: { id: 'nam_2', name: long },
  guards: {
    input: [
      {
        guard: 'grd_1',
        action: 'mask',
        result: 'masked',
        found: [{ action: 'mask', detector: 'email' }],
      },
      { guard: 'grd_2', action: 'refuse', result: 'not_run', found: [] },
    ],
    output: [{ guard: 'grd_3', action: 'flag' }],
  },
  question_changed: true,
  cache: 'possible',
  candidates: [
    {
      model: long,
      provider: 'prv_1',
      route: 'rte_1',
      estimated_credits: 1250000,
      first: false,
      budget_full: true,
    },
    {
      model: 'small-1',
      provider: 'prv_1',
      route: 'rte_2',
      estimated_credits: 40000,
      first: false,
      budget_full: false,
    },
  ],
  ceilings: [
    {
      subject_kind: 'user',
      subject_id: 'usr_2',
      window: 'day',
      limit_credits: 5000000,
      settled: 4900000,
      held: 90000,
      resets_at: '2026-12-25T00:00:00Z',
      stops: true,
    },
  ],
};

async function open(page: Page, look = 'light', width = 1440) {
  await page.emulateMedia({
    colorScheme: look === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  await page.setViewportSize({ width, height: 900 });
  if (look === 'rtl') {
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () => (document.documentElement.dir = 'rtl')),
    );
  }
  const person = { id: 'usr_2', display_name: 'Grace', email: 'grace@example.com' };
  await signIn(page, console_.origin, 'admin', {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/heimdall/v1/users': { users: [person], next_cursor: null },
    '/heimdall/v1/users/usr_2': person,
    '/heimdall/v1/keys': { keys: [], next_cursor: null },
    '/huginn/v1/admin/names': { names: [{ id: 'nam_1', name: 'chat', enabled: true }] },
    '/huginn/v1/admin/drivers': { drivers: [{ name: 'gemini' }] },
    '/huginn/v1/admin/providers': { providers: [{ id: 'prv_1', name: `cluster_${long}` }] },
    '/huginn/v1/admin/routes': { routes: [{ id: 'rte_2', upstream_model: 'small-one-2026' }] },
    '/huginn/v1/admin/guards': {
      guards: [
        { id: 'grd_1', title: 'Klantnummers en adressen' },
        { id: 'grd_2', title: 'Geen geheimen' },
        { id: 'grd_3', title: 'Antwoorden' },
      ],
    },
    '/huginn/v1/admin/rules': {
      rules: [
        { id: 'rul_1', title: 'Nachtdienst', when: [], then: {}, enabled: true, position: 1 },
        { id: 'rul_2', title: 'Support goedkoop', when: [], then: {}, enabled: true, position: 2 },
      ],
    },
  });
  const fake = {
    tries: [] as string[],
    status: 200,
    answer: full as object,
    /** Lets the waiting try go on. */
    release: () => {},
    wait: false,
  };
  await page.route('**/calls/try', async (one) => {
    fake.tries.push(one.request().postData() ?? '');
    if (fake.wait) await new Promise<void>((done) => (fake.release = done));
    await one.fulfill({ status: fake.status, json: fake.answer });
  });
  await page.goto(`${console_.origin}/console/try-call`);
  await page.getByRole('heading', { level: 1, name: 'Try a call' }).waitFor();
  return fake;
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
};
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

/** Looks at the whole page. A finding names its elements. */
async function sound(page: Page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => {
    type Violation = { id: string; nodes: { target: unknown[]; html: string }[] };
    type Axe = { run: () => Promise<{ violations: Violation[] }> };
    const { violations } = await (window as unknown as { axe: Axe }).axe.run();
    return violations.flatMap((one) =>
      one.nodes.map((node) => `${one.id}: ${node.target.join(' ')}: ${node.html}`),
    );
  });
  expect(found).toEqual([]);
}

/** Tab goes on until the control has the focus, and its line is seen. */
async function reach(page: Page, role: 'button' | 'textbox', name: string | RegExp) {
  const one = page.getByRole('main').getByRole(role, { name, exact: true });
  for (let n = 0; n < 60; n += 1) {
    if (await one.evaluate((el) => el === document.activeElement)) {
      expect(await one.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
      return one;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`not reached by Tab: ${name}`);
}

for (const width of [320, 1440]) {
  for (const look of ['light', 'dark', 'rtl']) {
    test(`a call by keyboard alone, ${look}, ${width} px`, async ({ page }) => {
      const fake = await open(page, look, width);
      await fits(page);
      await sound(page);
      await shot(page, `whole-before-${look}-${width}`);

      await reach(page, 'button', /^Name/);
      await page.keyboard.press('Enter');
      await page.keyboard.type('chat');
      await expect(page.getByRole('option', { name: 'chat' })).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('textbox', { name: 'Body' })).toHaveValue(/"model": "chat"/);
      const person = await reach(page, 'textbox', 'User');
      await page.keyboard.type('Gr');
      const found = page.getByRole('list', { name: 'People found' }).getByRole('button');
      await expect(found).toHaveCount(1);
      await page.keyboard.press('Tab');
      await expect(found).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(person).toBeFocused();
      await expect(person).toHaveValue(/Grace/);

      fake.wait = true;
      const button = await reach(page, 'button', 'Try the call');
      // Held down: the browser repeats the key.
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      const status = page.getByRole('status', { name: 'Result' });
      await expect(status).toContainText('Trying');
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      await expect.poll(() => fake.tries.length).toBe(1);
      fake.release();
      await expect(status).toContainText('It cannot be told');
      await page.keyboard.up('Enter');
      expect(fake.tries).toHaveLength(1);
      await expect(button).toBeFocused();
      await fits(page);
      await sound(page);
      await shot(page, `whole-unknown-${look}-${width}`);

      // The steps come after the form, one Tab each, and open and close by the keyboard.
      const steps = page.getByRole('list', { name: 'Step by step' });
      const first = steps.locator('details').first();
      const atFirst = () =>
        first.locator('summary').evaluate((one) => one === document.activeElement);
      for (let n = 0; n < 60 && !(await atFirst()); n += 1) await page.keyboard.press('Tab');
      await expect(first.locator('summary')).toBeFocused();
      await expect(first).toHaveAttribute('open', '');
      await page.keyboard.press('Enter');
      await expect(first).not.toHaveAttribute('open', '');
      await page.keyboard.press('Tab');
      await expect(steps.locator('details').nth(1).locator('summary')).toBeFocused();
      // Nothing is cut off inside a step either.
      const cut = await steps.evaluate((list) =>
        [...list.querySelectorAll<HTMLElement>('*')]
          .filter((one) => one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0)
          .map((one) => one.outerHTML.slice(0, 120)),
      );
      expect(cut).toEqual([]);
    });
  }
}

for (const width of [320, 1440]) {
  test(`the other answers, ${width} px`, async ({ page }) => {
    const fake = await open(page, 'light', width);
    await page.getByRole('main').getByRole('button', { name: /^Name/ }).click();
    await page.getByRole('option', { name: 'chat' }).click();
    await page.getByRole('textbox', { name: 'User' }).fill('usr_2');
    const button = page.getByRole('button', { name: 'Try the call' });
    const status = page.getByRole('status', { name: 'Result' });

    fake.answer = {
      ...full,
      outcome: 'allowed',
      error: null,
      depends_on: [],
      cache: 'off',
      steps: order.map((step) => ({ step, result: 'passed' })),
      guards: { input: [], output: [] },
      question_changed: false,
    };
    await button.click();
    await expect(status).toContainText('would be allowed, if nothing changes until then');
    await fits(page);
    await sound(page);
    await shot(page, `whole-allowed-${width}`);

    await page.getByRole('textbox', { name: 'Body' }).fill('{"model":"other"}');
    await expect(page.getByText('The form has changed since this try.')).toBeVisible();
    await sound(page);
    await shot(page, `whole-old-${width}`);

    fake.answer = {
      ...full,
      outcome: 'refused',
      depends_on: [],
      error: { status: 403, code: 'rule_refused', message: 'no', details: { reason: 'night' } },
      steps: order
        .slice(0, 4)
        .map((step) => ({ step, result: step === 'rules' ? 'refused' : 'passed' })),
      rule: { id: 'rul_2', then: { refuse: 'night' } },
      name: null,
      guards: { input: [], output: [] },
      candidates: [],
      ceilings: [],
      cache: 'off',
      question_changed: false,
    };
    await button.click();
    await expect(status).toContainText('would be refused');
    await fits(page);
    await sound(page);
    await shot(page, `whole-refused-${width}`);

    fake.status = 429;
    fake.answer = {
      error: {
        code: 'rate_limited',
        message: 'no',
        request_id: 'rqs_1',
        details: { retry_after: 40 },
      },
    };
    await button.click();
    await expect(page.getByRole('alert')).toContainText('Try again after');
    await fits(page);
    await sound(page);
    await shot(page, `whole-429-${width}`);
    // One for each of the three presses, and none by typing.
    expect(fake.tries).toHaveLength(3);
  });
}

test('the body is in no storage, address or title, and is gone after leaving and coming back', async ({
  page,
}) => {
  const secret = 'projekt-nachtfalke';
  const fake = await open(page);
  await page.getByRole('textbox', { name: 'User' }).fill('usr_2');
  await page.getByRole('textbox', { name: 'Body' }).fill(`{"model":"chat","input":"${secret}"}`);
  await page.getByRole('button', { name: 'Try the call' }).click();
  await expect(page.getByRole('status', { name: 'Result' })).toContainText('It cannot be told');
  expect(fake.tries[0]).toContain(secret);
  const kept = () =>
    page.evaluate(async () => {
      const bases = await indexedDB.databases();
      const caches_ = await caches.keys();
      return JSON.stringify([
        { ...localStorage },
        { ...sessionStorage },
        location.href,
        document.title,
        history.state,
        document.cookie,
        bases,
        caches_,
      ]);
    });
  expect(await kept()).not.toContain(secret);
  await page.getByRole('link', { name: 'Rules', exact: true }).first().click();
  await page.getByRole('button', { name: 'Leave and drop the change' }).click();
  await page.getByRole('heading', { level: 1, name: 'Rules' }).waitFor();
  expect(await kept()).not.toContain(secret);
  await page.goBack();
  await page.getByRole('heading', { level: 1, name: 'Try a call' }).waitFor();
  await expect(page.getByRole('textbox', { name: 'Body' })).not.toHaveValue(new RegExp(secret));
  // A reload does not bring it back either: the browser keeps form fields unless it is told not to.
  await page.getByRole('textbox', { name: 'Body' }).fill(`{"input":"${secret}"}`);
  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'Try a call' }).waitFor();
  await expect(page.getByRole('textbox', { name: 'Body' })).not.toHaveValue(new RegExp(secret));
});
