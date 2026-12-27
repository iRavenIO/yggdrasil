// @vitest-environment jsdom
// The page "Safe" against a fake Muninn.
import { screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { around, failure, json, show } from '../../test/render';
import { draftOf, inputs, kinds, sampleRows } from './safe/draft';
import { previewPath, ready } from './safe/Preview';
import { tablesOf } from './safe/template';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

const made = `CREATE TABLE IF NOT EXISTS "contacts" (
  id INTEGER PRIMARY KEY, -- the number, of a row
  name TEXT NOT NULL DEFAULT 'a, b',
  born DATE,
  friend BOOLEAN,
  weight REAL CHECK (weight > 0),
  UNIQUE (name)
)`;
const steps = [
  { step: 'folder', path: 'notes' },
  { step: 'table', path: 'data/main.db', statements: [made] },
];

const section = (id: string, position: number, over: object = {}) => ({
  id,
  position,
  title: { en: `Section ${position}` },
  description: {},
  icon: 'folder',
  kind: 'notes',
  source: { folder: 'notes' },
  config: {},
  visible_to: 'all',
  can_edit: true,
  enabled: true,
  min_template_version: 1,
  version: 3,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...over,
});

let views: ReturnType<typeof section>[];
let language: string;
let writes: { method: string; path: string; body: Record<string, unknown> }[];
let refuse: (() => Response) | undefined;

const write = async ({ request }: { request: Request }) => {
  const text = await request.text();
  writes.push({
    method: request.method,
    path: new URL(request.url).pathname.replace('/muninn/v1/admin/views', ''),
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  });
  if (refuse) return refuse();
  if (request.method === 'DELETE') return new Response(null, { status: 204 });
  return json(views[0] ?? section('viw_9', 1));
};

beforeEach(() => {
  views = [];
  language = 'en';
  writes = [];
  refuse = undefined;
  server.use(
    ...around(),
    http.get(at('/muninn/v1/admin/views'), () => json({ views })),
    http.get(at('/muninn/v1/admin/views/:id'), () => json({ ...views[0], version: 4 })),
    http.post(at('/muninn/v1/admin/views'), write),
    http.post(at('/muninn/v1/admin/views/order'), write),
    http.patch(at('/muninn/v1/admin/views/:id'), write),
    http.delete(at('/muninn/v1/admin/views/:id'), write),
    http.get(at('/muninn/v1/admin/templates'), () =>
      json({ templates: [{ id: 'tpl_1', for: 'user', is_default: true }] }),
    ),
    http.get(at('/muninn/v1/admin/templates/tpl_1'), () =>
      json({ id: 'tpl_1', versions: [{ version: 1, state: 'active', steps }] }),
    ),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [], next_cursor: null })),
    http.get(at('/odin/v1/settings/:name'), () => json({ value: language })),
  );
});
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});

const open = (role = 'admin') => show(log, '/safe-design', role);
type User = Awaited<ReturnType<typeof open>>['user'];
const press = async (user: User, name: string) =>
  user.click(await screen.findByRole('button', { name }));
const drawer = () => screen.getByRole('dialog');
const choose = async (user: User, label: string, option: string) => {
  await user.click(within(drawer()).getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const save = (user: User) => press(user, 'Save');
const sent = async () => {
  await waitFor(() => expect(writes).toHaveLength(1));
  return writes[0]!.body;
};
const newOf = async (user: User, kind: string) => {
  await press(user, 'New section');
  await user.type(within(drawer()).getByRole('textbox', { name: 'Title in EN' }), 'Mine');
  if (kind !== 'Notes') await choose(user, 'Kind', kind);
};

describe('the page "Safe"', () => {
  test('the tables of a template are read from its statements', () => {
    const [table] = tablesOf(steps as Parameters<typeof tablesOf>[0]);
    expect(table?.columns.map((one) => `${one.name} ${one.type}`)).toEqual([
      'id INTEGER',
      'name TEXT',
      'born DATE',
      'friend BOOLEAN',
      'weight REAL',
    ]);
  });

  test('notes are made', async () => {
    const { user } = await open();
    await screen.findByText('No sections yet');
    await newOf(user, 'Notes');
    await choose(user, 'Folder', 'notes');
    // The preview's frame is another document; this test has none to look into.
    const found = await axe.run(document.body, {
      iframes: false,
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(found.violations.map((one) => one.id)).toEqual([]);
    await save(user);
    expect(await sent()).toMatchObject({
      title: { en: 'Mine' },
      kind: 'notes',
      source: { folder: 'notes' },
      config: { sort: 'name', subfolders: false, starter: '' },
      visible_to: 'all',
      enabled: false,
    });
  }, 30_000);

  test('files are made', async () => {
    const { user } = await open();
    await newOf(user, 'Files');
    await choose(user, 'Folder', 'notes');
    await user.type(within(drawer()).getByRole('spinbutton', { name: /Largest file/ }), '5');
    await save(user);
    expect(await sent()).toMatchObject({ kind: 'files', config: { max_mb: 5, types: [] } });
  }, 30_000);

  test.each(['Table', 'Form'])(
    'a %s is made from the columns of the template',
    async (kind) => {
      const { user } = await open();
      await newOf(user, kind);
      await choose(user, 'Database file', 'data/main.db');
      await choose(user, 'Table', 'contacts');
      await press(user, 'Show the column name');
      await press(user, 'Show the column born');
      await press(user, 'Move born up');
      await user.click(within(drawer()).getByRole('checkbox', { name: 'name is required' }));
      await save(user);
      const body = await sent();
      expect(body).toMatchObject({
        source: {
          file: 'data/main.db',
          table: 'contacts',
          ...(kind === 'Form' && { row: 'first' }),
        },
        config: {
          columns: [
            { name: 'born', input: 'date' },
            { name: 'name', input: 'text', required: true, label: { en: 'Name' } },
          ],
        },
      });
    },
    30_000,
  );

  test('memory is made', async () => {
    const { user } = await open();
    await newOf(user, 'Memory');
    await user.click(within(drawer()).getByRole('switch', { name: 'People can add an entry' }));
    await save(user);
    expect(await sent()).toMatchObject({
      kind: 'memory',
      source: {},
      config: { kinds: ['fact', 'preference'], group_by: 'kind', can_add: true },
    });
  }, 30_000);

  test('a start from the template makes the sections that are missing, switched off', async () => {
    const { user } = await open();
    await press(user, 'Start from the template (2 sections)');
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[0]!.body).toMatchObject({ kind: 'notes', enabled: false });
    expect(writes[1]!.body).toMatchObject({
      kind: 'table',
      enabled: false,
      config: {
        columns: [
          { input: 'number' },
          { input: 'text' },
          { input: 'date' },
          { input: 'yes_no' },
          { input: 'number' },
        ],
      },
    });
  });

  test('sections are ordered, switched off and removed', async () => {
    views = [section('viw_1', 1), section('viw_2', 2)];
    const { user } = await open();
    await press(user, 'Move Section 2 up');
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ path: '/order', body: { ids: ['viw_2', 'viw_1'] } });
    await user.click(await screen.findByRole('switch', { name: 'Section 1 is on' }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]).toMatchObject({ path: '/viw_1', body: { enabled: false, version: 3 } });
    await press(user, 'Remove Section 1');
    await user.type(within(drawer()).getByRole('textbox'), 'Section 1');
    await press(user, 'Remove');
    await waitFor(() => expect(writes).toHaveLength(3));
    expect(writes[2]).toMatchObject({ method: 'DELETE', path: '/viw_1' });
  }, 30_000);

  test('a refusal stands beside the field it names, and nothing typed is lost', async () => {
    refuse = () => failure(400, 'invalid_request', { field: 'title.en', reason: 'not_a_text' });
    const { user } = await open();
    await newOf(user, 'Notes');
    await save(user);
    const title = within(drawer()).getByRole('textbox', { name: 'Title in EN' });
    const why = await within(drawer()).findByText('This is not a text, or it is too long.');
    expect(title.getAttribute('aria-describedby')).toContain(why.id);
    expect((title as HTMLInputElement).value).toBe('Mine');
  }, 30_000);

  test('a version conflict keeps what was typed and can be saved over', async () => {
    views = [section('viw_1', 1)];
    refuse = () => failure(409, 'version_conflict', { version: 4 });
    const { user } = await open();
    await press(user, 'Change Section 1');
    const icon = within(drawer()).getByRole('textbox', { name: 'Icon' });
    await user.clear(icon);
    await user.type(icon, 'book');
    await save(user);
    await within(drawer()).findByText(/Somebody else changed this section/);
    expect((icon as HTMLInputElement).value).toBe('book');
    refuse = undefined;
    await press(user, 'Save my version over it');
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]!.body).toMatchObject({ icon: 'book', version: 4 });
  }, 30_000);

  test('with reading only, all is shown and nothing can be changed', async () => {
    views = [section('viw_1', 1)];
    const { user } = await open('reader');
    await press(user, 'Look at Section 1');
    expect(within(drawer()).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(
      within(drawer()).getByRole('textbox', { name: 'Title in EN' }).closest('fieldset[disabled]'),
    ).not.toBeNull();
    for (const name of ['New section', 'Remove Section 1', /Start from/, /Move/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('switch', { name: 'Section 1 is on' })).toBeNull();
    expect(writes).toEqual([]);
  }, 30_000);

  test('the preview is told only at its own origin, and only its own frame is heard', async () => {
    views = [section('viw_1', 1)];
    const { user } = await open();
    await press(user, 'Change Section 1');
    const frame = within(drawer()).getByTitle('Preview') as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe(previewPath);
    expect(within(drawer()).getByText('The preview shows made-up rows.')).toBeTruthy();
    const told = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
    const say = (origin: string, source: Window | null) =>
      window.dispatchEvent(new MessageEvent('message', { data: { type: ready }, origin, source }));
    say('https://elsewhere.example', frame.contentWindow);
    say(window.location.origin, window);
    expect(told).not.toHaveBeenCalled();
    say(window.location.origin, frame.contentWindow);
    expect(told).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'odin:preview-section', theme: 'light' }),
      window.location.origin,
    );
  }, 30_000);

  test.each(['nl', 'de', 'fr'])(
    'a start from the template gives the title in the default language %s',
    async (spoken) => {
      language = spoken;
      const { user } = await open();
      await press(user, 'Start from the template (2 sections)');
      await waitFor(() => expect(writes).toHaveLength(2));
      expect(writes[0]!.body['title']).toMatchObject({ [spoken]: 'Notes', en: 'Notes' });
      expect(writes[1]!.body['title']).toMatchObject({ [spoken]: 'Contacts' });
    },
  );

  test('a refused section does not stop the others, and is named with its reason', async () => {
    let first = true;
    refuse = undefined;
    server.use(
      http.post(at('/muninn/v1/admin/views'), async (info) => {
        if (!first) return write(info);
        first = false;
        return failure(400, 'invalid_request', { field: 'config.key', reason: 'key_needed' });
      }),
    );
    const { user } = await open();
    await press(user, 'Start from the template (2 sections)');
    await screen.findByText('1 section was not made:');
    screen.getByText(/notes: config.key: This table needs a column/);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.body['kind']).toBe('table');
  });

  test('nothing is offered from the template while the sections are not known', async () => {
    let templates = 0;
    server.use(
      http.get(at('/muninn/v1/admin/views'), () => failure(500, 'internal_error')),
      http.get(at('/muninn/v1/admin/templates/tpl_1'), () => {
        templates += 1;
        return json({ id: 'tpl_1', versions: [{ version: 1, state: 'active', steps }] });
      }),
    );
    await open();
    await screen.findByRole('button', { name: 'Try again' });
    await waitFor(() => expect(templates).toBe(1));
    expect(screen.queryByRole('button', { name: /Start from/ })).toBeNull();
  });

  test('only what was changed is sent, so a section with a lost source can be renamed', async () => {
    views = [section('viw_1', 1, { source: { folder: 'gone' }, min_template_version: 3 })];
    const { user } = await open();
    await press(user, 'Change Section 1');
    await user.type(within(drawer()).getByRole('textbox', { name: 'Title in EN' }), '!');
    await save(user);
    expect(await sent()).toEqual({ title: { en: 'Section 1!' }, version: 3 });
  });

  test('an emptied template version is sent as the first one', async () => {
    views = [section('viw_1', 1, { min_template_version: 3 })];
    const { user } = await open();
    await press(user, 'Change Section 1');
    await user.clear(within(drawer()).getByRole('spinbutton', { name: /template version/ }));
    await save(user);
    expect(await sent()).toEqual({ min_template_version: 1, version: 3 });
  });

  test('a refused column is told once, beside the column with that name', async () => {
    const column = (name: string) => ({ name, label: { en: name }, input: 'text' });
    views = [
      section('viw_1', 1, {
        kind: 'table',
        source: { file: 'data/main.db', table: 'contacts' },
        config: { columns: [column('name'), column('born')] },
      }),
    ];
    refuse = () =>
      failure(400, 'invalid_request', { field: 'config.columns.1.label', reason: 'missing' });
    const { user } = await open();
    await press(user, 'Change Section 1');
    await save(user);
    const beside = () =>
      within(drawer())
        .getAllByRole('alert')
        .map((one) => one.parentElement!.querySelector('p')!.textContent);
    await within(drawer()).findByText('This is needed.');
    expect(beside()).toEqual(['born']);
    await press(user, 'Move born up');
    expect(beside()).toEqual(['born']);
  }, 30_000);

  test('the dialog that removes does not show an older failure', async () => {
    views = [section('viw_1', 1)];
    refuse = () => failure(409, 'version_conflict');
    const { user } = await open();
    await user.click(await screen.findByRole('switch', { name: 'Section 1 is on' }));
    await screen.findByRole('alert');
    await press(user, 'Remove Section 1');
    expect(within(drawer()).queryByRole('alert')).toBeNull();
  });
});

// What the portal's page takes and how it reads it (draupnir, pages/safe/SectionPreview.tsx and
// inputs.tsx).
describe('the made-up rows of the preview', () => {
  const rows = (over: object) =>
    sampleRows({ ...draftOf(), folder: 'notes/', ...over }, 'en') as Record<string, unknown>[];
  const columns = (names: typeof inputs) =>
    names.map((input) => ({
      name: input,
      input,
      label: { en: input },
      choices: [{ value: 'a', label: { en: 'A' } }],
    }));

  test('a value of each input has the form that a real row has', () => {
    const [first] = rows({ kind: 'table', columns: columns(inputs) });
    expect(first).toEqual({
      text: 'text 1',
      long_text: 'long_text 1',
      number: 7,
      money: 1250,
      date: '2026-01-11',
      time: '11:00',
      date_time: '2026-01-11T11:00:00Z',
      yes_no: 1,
      choice: 'a',
      many_choices: '["a"]',
      email: 'sample1@example.com',
      phone: '+31 20 000 0001',
      link: 'https://example.com/1',
      file: 'fil_sample1',
    });
  });

  test('every value is a text, a number or nothing, and a choice without choices is nothing', () => {
    const bare = columns(['choice', 'many_choices']).map((one) => ({ ...one, choices: [] }));
    expect(rows({ kind: 'form', columns: bare })).toEqual([{ choice: null, many_choices: null }]);
    for (const kind of kinds) {
      for (const row of rows({ kind, columns: columns(inputs) })) {
        for (const value of Object.values(row)) {
          expect(value === null || ['string', 'number'].includes(typeof value)).toBe(true);
        }
      }
    }
  });

  test('notes, files and memory have the fields the portal reads', () => {
    expect(rows({ kind: 'notes' })[0]).toEqual({ path: 'notes/note-1.md' });
    expect(rows({ kind: 'files' })[0]).toEqual({ path: 'notes/file-1.pdf' });
    expect(rows({ kind: 'memory' })[0]).toEqual({
      kind: 'fact',
      text: 'Sample 1',
      at: '2026-01-11T11:00:00Z',
      author: 'assistant',
    });
  });
});
