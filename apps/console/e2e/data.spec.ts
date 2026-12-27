// The space of a user and a shared space in Chromium: by keyboard, at 320 px and wide, light, dark and
// from right to left; with names made to harm, a hundred thousand files, two hundred columns and a
// large cell. Everything is invented. SHOTS names a folder for pictures.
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

const day = '2026-12-20T09:30:00.000Z';
interface Entry {
  id: string;
  path: string;
  kind: string;
  size: number;
  version: number;
}
const file = (n: number, path: string, more: Partial<Entry> = {}) => ({
  id: `fil_${String(n).padStart(6, '0')}`,
  path,
  kind: path.endsWith('.md') ? 'note' : path.endsWith('.db') ? 'table' : 'text',
  media_type: 'text/plain',
  version: 3,
  size: 40,
  sha256: 'x',
  changed_at: day,
  changed_by: 'user',
  deleted_at: null,
  tags: [],
  ...more,
});
const odd = [
  '../../etc/passwd',
  '<img src=x onerror=document.title="harm">.md',
  '__proto__',
  'constructor',
  'factuur\u202Efdp.exe',
  'javascript:document.title="harm"',
  `${'heel-lange-naam-zonder-einde'.repeat(9)}.md`,
  'שלום/עולם.md',
  'notes/2026/plan.md',
  'todo.md',
].map((path, n) => file(n, path));

const text = '# Plan\n\n[here](https://evil.test) **now**\n\n- one\n- two';

async function open(page: Page, path: string, role: string, look = 'light', width = 1440) {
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
  const shared = {
    id: 'spc_1',
    name: 'Handboek',
    description: 'Hoe wij werken',
    read: 'all_users',
    write: ['grp_1'],
    template_id: null,
    state: 'ready',
    version: 4,
    created_by: 'usr_1',
    created_at: day,
    updated_at: day,
  };
  const numbers = {
    files: 10,
    bytes: 4_200_000,
    limit_bytes: 1_073_741_824,
    head: 9,
    changed_at: day,
    template: { id: 'tpl_1', version: 1 },
  };
  const elsewhere = await signIn(page, console_.origin, role, {
    '/odin/v1/install': { state: 'installed', version: '1' },
    '/odin/v1/brand': { name: 'Made up', logo_url: '' },
    '/odin/v1/alerts': { alerts: [], next_cursor: null },
    '/odin/v1/settings/muninn.members.access': {
      name: 'muninn.members.access',
      value: 'logged',
    },
    // The member who looks: the name below the column is read.
    '/heimdall/v1/users/usr_1': { id: 'usr_1', display_name: 'Ada', email: 'a@test' },
    '/heimdall/v1/users/usr_9': { id: 'usr_9', display_name: 'Ines Duarte', email: 'i@test' },
    '/heimdall/v1/groups': { groups: [{ id: 'grp_1', name: 'Support', members: 2 }] },
    '/muninn/v1/spaces/usr_9': { ...numbers, kind: 'user' },
    '/muninn/v1/spaces/spc_1': { ...numbers, kind: 'shared' },
    '/muninn/v1/admin/shared': { spaces: [shared] },
    '/muninn/v1/admin/shared/spc_1': shared,
  });
  const fake = {
    files: odd as ReturnType<typeof file>[],
    text,
    /** Everything that shows content, in its order. */
    asked: [] as string[],
    bases: [] as (string | undefined)[],
    schema: { tables: [], user_version: 0 } as object,
    rows: [] as unknown[][],
  };
  await page.route(/\/muninn\/v1\/spaces\/[^/]+\//, async (one) => {
    const url = new URL(one.request().url());
    const [, , , , , what, name, more] = url.pathname.split('/');
    fake.asked.push(`${one.request().method()} ${what}${more ? ` ${more}` : ''}`);
    if (what === 'sql') {
      const json =
        name === 'schema'
          ? fake.schema
          : { columns: [], rows: fake.rows, truncated: false, version: 3 };
      return one.fulfill({ json });
    }
    if (what === 'refs') return one.fulfill({ json: { refs: [], unread: [] } });
    if (name === undefined) {
      const prefix = url.searchParams.get('prefix') ?? '';
      const from = Number(url.searchParams.get('after') ?? 0);
      const to = from + Number(url.searchParams.get('limit'));
      const all = fake.files.filter((each) => each.path.startsWith(prefix));
      return one.fulfill({
        json: { files: all.slice(from, to), next_after: to < all.length ? String(to) : null },
      });
    }
    if (more === 'versions') {
      const versions = [1, 2, 3].map((version) => ({
        version,
        size: 40,
        at: day,
        author: 'user',
        commit: version,
      }));
      return one.fulfill({ json: { versions } });
    }
    if (one.request().method() === 'PUT') {
      const base = one.request().headers()['odin-base'];
      fake.bases.push(base);
      const found = fake.files.find((each) => decodeURIComponent(name) === `path:${each.path}`)!;
      if (Number(base) !== found.version) {
        const details = { file: found.id, version: found.version };
        return one.fulfill({
          status: 409,
          json: { error: { code: 'version_conflict', message: 'no', details } },
        });
      }
      found.version += 1;
      return one.fulfill({ json: { commit: 10, file: found } });
    }
    return one.fulfill({
      body: fake.text,
      headers: { 'content-type': 'text/html', 'odin-version': '3' },
    });
  });
  await page.goto(`${console_.origin}/console${path}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  return { fake, elsewhere };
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

/** Tab goes on until the button has the focus, and its line is seen. */
async function reach(page: Page, name: string) {
  const one = page.getByRole('main').getByRole('button', { name, exact: true });
  for (let n = 0; n < 120; n += 1) {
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
    test(`the space of a user by keyboard, ${look}, ${width} px`, async ({ page }) => {
      const { fake, elsewhere } = await open(page, '/spaces/usr_9', 'owner', look, width);
      await expect(page.getByRole('main')).toContainText('Opening this is recorded');
      await expect(page.getByRole('button', { name: 'Open the files' })).toBeVisible();
      await fits(page);
      await sound(page);
      await shot(page, `space-gate-${look}-${width}`);
      expect(fake.asked).toEqual([]);

      await reach(page, 'Open the files');
      await page.keyboard.press('Enter');
      const heading = page.getByRole('heading', { name: 'All files' });
      await expect(heading).toBeFocused();
      await expect(page.getByRole('button', { name: 'Open todo.md' })).toBeVisible();
      const files = page.getByRole('region', { name: 'Files' });
      await expect(files.getByRole('status').first()).toContainText('10 files');
      await fits(page);
      await sound(page);
      await shot(page, `space-list-${look}-${width}`);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

      await reach(page, 'Folder notes/');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { name: /begins with notes\// })).toBeFocused();
      await expect(page.getByRole('button', { name: 'Open todo.md' })).toHaveCount(0);
      await page.goBack();
      await expect(heading).toBeFocused();

      await reach(page, 'Open todo.md');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { name: 'todo.md' })).toBeFocused();
      await reach(page, 'Show the text');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('main')).toContainText('All of version 3');
      await page.getByRole('tab', { name: 'Preview' }).click();
      await expect(page.getByRole('main')).toContainText('here (https://evil.test)');
      await reach(page, 'Show the versions');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('table', { name: 'Versions' })).toBeVisible();
      await fits(page);
      await sound(page);
      await shot(page, `space-file-${look}-${width}`);

      await page.getByRole('button', { name: 'Back to the list' }).click();
      await expect(page.getByRole('button', { name: 'Open todo.md' })).toBeFocused();
      // The list was read twice for two places, and never again on the way back.
      expect(fake.asked).toEqual(['GET files', 'GET files', 'GET files', 'GET files versions']);
      expect(page.url()).toBe(`${console_.origin}/console/spaces/usr_9`);
      expect(await page.title()).not.toContain('harm');
      expect(elsewhere).toEqual([]);
    });
  }
}

test('a download has a clean name, and nothing of it is opened here', async ({ page }) => {
  const { fake } = await open(page, '/spaces/usr_9', 'owner');
  fake.files = [file(1, 'a/../factuur\u202Elmth.html', { kind: 'blob', size: 30 })];
  fake.text = '<script>top.name="harm"</script>'.slice(0, 30);
  await page.getByRole('button', { name: 'Open the files' }).click();
  await page.getByRole('button', { name: /^Open a/ }).click();
  const popups: string[] = [];
  page.context().on('page', (one) => popups.push(one.url()));
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download/ }).click();
  const given = await coming;
  expect(given.suggestedFilename()).toBe('factuurlmth.html');
  expect(readFileSync(await given.path(), 'utf8')).toBe(fake.text);
  expect(popups).toEqual([]);
  expect(page.url()).toBe(`${console_.origin}/console/spaces/usr_9`);
  expect(await page.evaluate(() => window.name)).toBe('');
});

test('a hundred thousand files: pages of the server, few rows drawn, back at the same file', async ({
  page,
}) => {
  const { fake } = await open(page, '/spaces/usr_9', 'owner');
  fake.files = Array.from({ length: 100_000 }, (_, n) =>
    file(n, `f${String(n).padStart(6, '0')}.txt`),
  );
  await page.getByRole('button', { name: 'Open the files' }).click();
  const status = page.getByRole('region', { name: 'Files' }).getByRole('status').first();
  await expect(status).toContainText('The first 100 files. There are more.');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(status).toContainText('The first 200 files');
  const table = page.getByRole('table', { name: 'All files' });
  const last = page.getByRole('button', { name: 'Open f000180.txt' });
  await expect
    .poll(
      async () => {
        // Not further than the row: the end of the table would load a page more.
        if (await last.isVisible()) return true;
        await table.evaluate((el) => (el.parentElement!.scrollTop += 600));
        return false;
      },
      { intervals: [100] },
    )
    .toBe(true);
  expect(await table.locator('tbody tr').count()).toBeLessThan(60);
  const before = fake.asked.length;
  await last.click();
  await page.getByRole('heading', { name: 'f000180.txt' }).waitFor();
  await page.goBack();
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  expect(fake.asked).toHaveLength(before);
});

for (const width of [320, 1440]) {
  test(`a table of a million rows and two hundred columns, ${width} px`, async ({ page }) => {
    const { fake } = await open(page, '/shared/spc_1', 'reader', 'light', width);
    fake.files = [file(1, 'groot.db')];
    const names = Array.from({ length: 200 }, (_, n) => (n === 1 ? '__proto__' : `kolom ${n}`));
    fake.schema = {
      user_version: 0,
      tables: [
        {
          name: 'metingen',
          columns: names.map((name) => ({
            name,
            type: 'TEXT',
            notnull: false,
            pk: 0,
            default: null,
          })),
          indexes: [],
        },
      ],
    };
    fake.rows = Array.from({ length: 101 }, () =>
      Array.from({ length: 30 }, (_, n) =>
        n === 0 ? ['text', 'lang '.repeat(61).slice(0, 301), 2_000_000] : ['integer', 7, 8],
      ).flat(),
    );
    await page.getByRole('button', { name: 'Read again' }).click();
    await page.getByRole('button', { name: 'Open groot.db' }).click();
    await page.getByRole('button', { name: 'Show the tables' }).click();
    await page.getByRole('button', { name: 'Rows of metingen' }).click();
    const main = page.getByRole('main');
    await expect(main).toContainText('Rows 1 to 100 of version 3. There are more.');
    await expect(main).toContainText('Columns 1 to 30 of 200.');
    await expect(main.getByText('cut, 2 MB in all').first()).toBeVisible();
    expect(await main.locator('td').count()).toBeLessThan(2_000);
    await fits(page);
    await sound(page);
    await shot(page, `shared-table-${width}`);
    // A reader may ask and not change.
    await expect(page.getByRole('button', { name: 'Run as a change' })).toHaveCount(0);
  });

  test(`a note that somebody else saved meanwhile, ${width} px`, async ({ page }) => {
    const { fake } = await open(page, '/shared/spc_1', 'developer', 'light', width);
    fake.files = [file(1, 'plan.md')];
    await page.getByRole('button', { name: 'Read again' }).click();
    await expect(page.getByRole('button', { name: 'Open todo.md' })).toHaveCount(0);
    await fits(page);
    await sound(page);
    await shot(page, `shared-space-${width}`);
    await page.getByRole('button', { name: 'Open plan.md' }).click();
    await page.getByRole('button', { name: 'Edit the note' }).click();
    const editor = page.getByRole('textbox', { name: 'Text of the note' });
    await editor.click();
    await page.keyboard.type('mijn ');
    fake.files[0]!.version = 5;
    await page.getByRole('button', { name: 'Save as version 4' }).click();
    await expect(page.getByRole('main')).toContainText('Version 5 was saved by somebody else');
    await fits(page);
    await sound(page);
    await shot(page, `shared-conflict-${width}`);

    // Back asks first, and "stay" keeps the text.
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible();
    await sound(page);
    await page.getByRole('button', { name: 'Stay here' }).click();
    await expect(editor).toContainText('mijn');
    await page.getByRole('button', { name: 'Save mine as version 6' }).click();
    await expect(page.getByRole('main')).toContainText('Saved as version 6');
    expect(fake.bases).toEqual(['3', '5']);
  });

  test(`the shared spaces and making one, ${width} px`, async ({ page }) => {
    await open(page, '/shared', 'admin', width === 320 ? 'dark' : 'light', width);
    await expect(page.getByRole('link', { name: 'Handboek' })).toBeVisible();
    await fits(page);
    await sound(page);
    await shot(page, `shared-list-${width}`);
    await page.getByRole('button', { name: 'Make a shared space' }).click();
    await page.getByRole('radio', { name: 'Chosen groups' }).click();
    await expect(page.getByText('Groups that read')).toBeVisible();
    await fits(page);
    await sound(page);
    await shot(page, `shared-form-${width}`);
  });
}
