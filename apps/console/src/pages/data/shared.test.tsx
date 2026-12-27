// @vitest-environment jsdom
// Shared spaces: who may see and change them, and the editor of a note that never writes over a
// version nobody looked at.
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { heimdall } from '../../test/fake';
import { file, muninn, sharedSpace } from '../../test/muninn';
import { accessible, around, failure, show } from '../../test/render';

const { server, log } = heimdall();
const fake = muninn(server);
const { state } = fake;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  Object.assign(log, { renewals: [], revoked: [], issued: [], expiresIn: 600, next: 1 });
  server.use(...around());
  fake.start();
  state.numbers.kind = 'shared';
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const main = () => screen.getByRole('main');
const writes = () => fake.asked.filter((one) => one.method !== 'GET');
const body = (one: { body: string } | undefined) => JSON.parse(one!.body) as unknown;
const field = (name: string) => screen.findByRole('textbox', { name });

describe('the list', () => {
  test.each([
    ['owner', true],
    ['admin', true],
    ['developer', false],
    ['reader', false],
  ])('for the role %s; it may make one: %s', async (role, may) => {
    state.shared = [
      sharedSpace(),
      sharedSpace({ id: 'spc_2', name: 'Sales', read: ['grp_2'], write: [], state: 'making' }),
    ];
    await show(log, '/shared', role);
    const table = await screen.findByRole('table', { name: 'Shared spaces' });
    const [, first, second] = within(table).getAllByRole('row');
    expect(first!.textContent).toContain('Every user');
    await waitFor(() => expect(first!.textContent).toContain('Support'));
    expect(second!.textContent).toContain('Sales');
    expect(second!.textContent).toContain('nobody reaches it yet');
    expect(within(main()).queryAllByRole('button', { name: 'Make a shared space' })).toHaveLength(
      may ? 1 : 0,
    );
    // A list shows no content.
    expect(fake.content()).toEqual([]);
    await accessible();
  });

  test('no shared space, and a store that does not answer', async () => {
    state.shared = [];
    await show(log, '/shared', 'reader');
    await screen.findByText('There is no shared space');
  });

  test('one that cannot be made from its template says so, and may be asked for again', async () => {
    state.instead = (one) => (one.method === 'POST' ? failure(503, 'space_not_made') : undefined);
    const { user } = await show(log, '/shared', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Make a shared space' }));
    await user.type(await field('Name'), 'Prices');
    await user.click(screen.getByRole('radio', { name: 'Every user' }));
    await user.click(screen.getByRole('button', { name: 'Make the space' }));
    await screen.findByText(/could not be made from its template\. An administrator has been told/);
    state.instead = undefined;
    await user.click(screen.getByRole('button', { name: 'Make the space' }));
    await screen.findByRole('heading', { level: 1, name: 'Prices' });
  });

  test('Cancel asks before the typed name of a new space is thrown away', async () => {
    const { user } = await show(log, '/shared', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Make a shared space' }));
    await user.type(await field('Name'), 'Prices');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('button', { name: 'Stay here' }));
    expect((await field('Name')).getAttribute('value')).toBe('Prices');
  });

  test('making one: who reads is chosen, never assumed', async () => {
    const { user } = await show(log, '/shared', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Make a shared space' }));
    await user.type(await field('Name'), 'Prices');
    const make = screen.getByRole('button', { name: 'Make the space' });
    await user.click(make);
    await screen.findByText('Choose who may read.');
    expect(writes()).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Every user' }));
    await user.click(make);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body(writes()[0])).toEqual({
      name: 'Prices',
      description: '',
      read: 'all_users',
      write: [],
    });
    await screen.findByRole('heading', { level: 1, name: 'Prices' });
  });

  test.each([
    [{ field: 'name', reason: 'taken' }, 409, 'version_conflict', /name is taken/],
    [
      { field: 'write', reason: 'not_in_read', groups: ['grp_2'] },
      400,
      'invalid_request',
      /writes must also read: Sales/,
    ],
    [
      { field: 'read', reason: 'unknown_group', groups: ['grp_9'] },
      400,
      'invalid_request',
      /not there any more: grp_9/,
    ],
    [{ store: 'cache' }, 503, 'store_unavailable', /The cache does not answer/],
  ])('a refusal is said in words (%#)', async (details, status, code, words) => {
    state.instead = (one) => (one.method === 'POST' ? failure(status, code, details) : undefined);
    const { user } = await show(log, '/shared', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Make a shared space' }));
    await user.type(await field('Name'), 'Prices');
    await user.click(screen.getByRole('radio', { name: 'Every user' }));
    await user.click(screen.getByRole('button', { name: 'Make the space' }));
    await screen.findByText(words);
  });
});

describe('one shared space', () => {
  test('its files are opened without a record, and the page says so', async () => {
    await show(log, '/shared/spc_1', 'reader');
    await screen.findByRole('heading', { level: 1, name: 'Handbook' });
    await screen.findByRole('button', { name: 'Open todo.md' });
    expect(main().textContent).toContain('A look at a shared space is not recorded');
    // A reader changes nothing.
    expect(within(main()).queryByRole('button', { name: /new note|remove|change/i })).toBeNull();
    await accessible();
  });

  test('one that is being made is not asked for its files', async () => {
    state.shared = [sharedSpace({ state: 'making' })];
    const { client } = await show(log, '/shared/spc_1', 'owner');
    await screen.findByText(/nobody reaches it yet/);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(fake.asked.map((one) => one.path)).toEqual(['/muninn/v1/admin/shared/spc_1']);
  });

  test('one that is not there', async () => {
    await show(log, '/shared/spc_7', 'owner');
    await screen.findByText(/There is no such shared space/);
    expect(fake.content()).toEqual([]);
  });

  test('changing it sends the version that was read; a change by somebody else is said', async () => {
    const { user } = await show(log, '/shared/spc_1', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Change' }));
    const name = await field('Name');
    await user.clear(name);
    await user.type(name, 'Book');
    state.instead = (one) =>
      one.method === 'PATCH' ? failure(409, 'version_conflict', { version: 5 }) : undefined;
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/changed since you opened it/);
    expect(body(writes()[0])).toMatchObject({ version: 4, name: 'Book', write: ['grp_1'] });
    // What was typed is still there.
    expect((await field('Name')).getAttribute('value')).toBe('Book');
  });

  test('removing asks for the name and says what is lost', async () => {
    const { user } = await show(log, '/shared/spc_1', 'owner');
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('cannot be brought back');
    const remove = within(dialog).getByRole('button', { name: 'Remove the space' });
    expect(remove.hasAttribute('disabled')).toBe(true);
    await user.type(within(dialog).getByRole('textbox'), 'Handbook');
    await user.click(remove);
    await screen.findByText('There is no shared space');
    expect(writes().map((one) => `${one.method} ${one.path}`)).toEqual([
      'DELETE /muninn/v1/admin/shared/spc_1',
    ]);
  });
});

describe('a file of a shared space', () => {
  const look = async (one: ReturnType<typeof file>, role = 'developer', content?: string) => {
    state.files = [one];
    if (content !== undefined) state.content[one.id] = content;
    const view = await show(log, '/shared/spc_1', role);
    await view.user.click(await screen.findByRole('button', { name: `Open ${one.path}` }));
    await screen.findByRole('button', { name: 'Back to the list' });
    return view;
  };
  const editor = async (label: RegExp | string) => {
    // The editor names itself inside its shadow root.
    await screen.findByText(label);
    const inside = [...document.querySelectorAll('*')]
      .map((one) => one.shadowRoot?.querySelector<HTMLElement>('[role="textbox"]'))
      .filter((one) => one && one.getAttribute('aria-label')!.match(label));
    return inside[0]!;
  };
  /** Writes at the start of the editor, as CodeMirror takes it. */
  const write = async (label: string, text: string) => {
    const { EditorView } = await import('@codemirror/view');
    const at = EditorView.findFromDOM(await editor(label))!;
    act(() => at.dispatch({ changes: { from: 0, insert: text } }));
  };
  const puts = () => writes().filter((one) => one.method === 'PUT');

  test('a note is saved on the version it was read from', async () => {
    const { user } = await look(file('notes/plan é.md'), 'developer', 'old\r\ntext');
    await user.click(screen.getByRole('button', { name: 'Edit the note' }));
    await write('Text of the note', 'new ');
    await user.click(screen.getByRole('button', { name: 'Save as version 4' }));
    await screen.findByText(/Saved as version 4/);
    const [put] = puts();
    expect(decodeURIComponent(put!.path)).toBe(
      '/muninn/v1/spaces/spc_1/files/path:notes/plan é.md',
    );
    expect(put!.path).toContain('notes%2Fplan');
    expect(put!.headers.get('odin-base')).toBe('3');
    expect(put!.headers.get('Idempotency-Key')).toBeTruthy();
    // The line ends of the file stay what they were.
    expect(put!.body).toBe('new old\r\ntext');
  });

  test('a conflict shows both versions; replacing theirs is a choice of its own', async () => {
    const one = file('plan.md');
    const { user } = await look(one, 'developer', 'old');
    await user.click(screen.getByRole('button', { name: 'Edit the note' }));
    await write('Text of the note', 'mine ');
    state.files[0]!.version = 5;
    state.content[one.id] = 'theirs';
    await user.click(screen.getByRole('button', { name: 'Save as version 4' }));
    await screen.findByText(/Version 5 was saved by somebody else/);
    expect((await editor('Version 5, saved by somebody else')).textContent).toContain('theirs');
    expect((await editor('Text of the note')).textContent).toContain('mine old');
    await accessible();
    expect(puts()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Save mine as version 6' }));
    await screen.findByText(/Saved as version 6/);
    expect(puts()[1]!.headers.get('odin-base')).toBe('5');
  });

  test('a text that is not saved is not lost by going back', async () => {
    const { user } = await look(file('plan.md'), 'developer', 'old');
    await user.click(screen.getByRole('button', { name: 'Edit the note' }));
    await write('Text of the note', 'mine ');
    // Nothing on the page takes the editor away either.
    for (const name of ['Put into the trash', 'Move or rename'])
      expect(screen.getByRole('button', { name }).hasAttribute('disabled')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stay here' }));
    expect((await editor('Text of the note')).textContent).toContain('mine old');
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    await user.click(await screen.findByRole('button', { name: 'Leave and drop the change' }));
    await screen.findByRole('button', { name: 'Open plan.md' });
    expect(puts()).toEqual([]);
  });

  test.each([
    ['whose line ends are mixed', 'a\r\nb\nc', /line ends/],
    ['with a sign the editor would drop', 'a\rb', /line ends/],
  ])('a note %s is shown, not edited', async (_, content, words) => {
    const { user } = await look(file('plan.md'), 'developer', content);
    await user.click(screen.getByRole('button', { name: 'Edit the note' }));
    await screen.findByText(words);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  test('a note with stated references is not edited: a save here would drop them', async () => {
    state.refs = [
      { how: 'stated', file: null, name: '', heading: '', broken: false, hidden: true },
    ];
    const { user } = await look(file('plan.md'));
    await user.click(screen.getByRole('button', { name: 'Edit the note' }));
    await screen.findByText(/An application stated references/);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  test('a note too long for the editor is not offered to it', async () => {
    await look(file('plan.md', { size: 262_145 }));
    expect(screen.queryByRole('button', { name: 'Edit the note' })).toBeNull();
    screen.getByText(/longer than the editor takes/);
  });

  test('a reader sees the text and no way to change it', async () => {
    const { user } = await look(file('plan.md'), 'reader');
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await screen.findByText(/All of version 3/);
    expect(
      within(main()).queryByRole('button', { name: /edit|trash|move|newest|statement/i }),
    ).toBeNull();
    expect(writes()).toEqual([]);
  });

  test('a note is shown as it will read; a link is not one here', async () => {
    const { user } = await look(
      file('plan.md'),
      'reader',
      '# Plan\n\n[here](javascript:alert(1)) **now** <img src=x onerror=alert(1)>',
    );
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await user.click(await screen.findByRole('tab', { name: 'Preview' }));
    await screen.findByRole('heading', { name: 'Plan' });
    expect(main().textContent).toContain('here (javascript:alert(1)) now <img');
    expect(main().querySelector('img, a[href^="javascript"]')).toBeNull();
  });

  test('a new note is made only where nothing is', async () => {
    state.files = [];
    const { user } = await show(log, '/shared/spc_1', 'developer');
    await user.click(await screen.findByRole('button', { name: 'New note' }));
    const path = await field('Path');
    await user.type(path, 'notes/new');
    await user.click(screen.getByRole('button', { name: 'Make the note' }));
    await screen.findByText(/ends with .md/);
    expect(writes()).toEqual([]);
    await user.type(path, '.md');
    await user.click(screen.getByRole('button', { name: 'Make the note' }));
    await screen.findByRole('heading', { name: 'notes/new.md' });
    expect(puts()[0]!.headers.get('odin-base')).toBe('0');
    expect(window.location.href).not.toContain('new');
  });

  test.each([
    ['taken', /There is a file at this path already/],
    ['case_clash', /differs only by capital letters/],
    ['reserved', /belong to Muninn/],
    ['a_new_one', /This path is not allowed/],
  ])('a path that is refused: %s', async (reason, words) => {
    const { user } = await look(file('plan.md'));
    state.instead = (one) =>
      one.path.endsWith('/move') ? failure(400, 'path_invalid', { reason }) : undefined;
    await user.click(screen.getByRole('button', { name: 'Move or rename' }));
    const path = await field('Path');
    await user.clear(path);
    await user.type(path, 'other.md');
    await user.click(screen.getByRole('button', { name: 'Move the file' }));
    await screen.findByText(words);
    expect(body(writes()[0])).toEqual({ path: 'other.md', base: 3 });
  });

  test('to the trash and out of it', async () => {
    const { user } = await look(file('plan.md'));
    await user.click(screen.getByRole('button', { name: 'Put into the trash' }));
    await screen.findByText(/In the trash since/);
    expect(writes()[0]!.headers.get('odin-base')).toBe('3');
    expect(writes()[0]!.query.get('purge')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit the note' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Take out of the trash' }));
    await screen.findByRole('button', { name: 'Put into the trash' });
    expect(body(writes()[1])).toEqual({ base: 3 });
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    // The list is read again after a change.
    await screen.findByRole('button', { name: 'Open plan.md' });
  });

  test('an older version is made the newest, and none is lost', async () => {
    state.versions = [2, 3].map((version) => ({
      version,
      size: 5,
      at: '2026-12-01T10:00:00.000Z',
      author: 'user:usr_9',
      commit: version,
    }));
    const { user } = await look(file('plan.md'));
    await user.click(screen.getByRole('button', { name: 'Show the versions' }));
    const table = await screen.findByRole('table', { name: 'Versions' });
    expect(within(table).queryByRole('button', { name: 'Make version 3 the newest' })).toBeNull();
    await user.click(within(table).getByRole('button', { name: 'Make version 2 the newest' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body(writes()[0])).toEqual({ base: 3, version: 2 });
    await screen.findByText(/^4$/);
  });
});

describe('a statement on a table file', () => {
  const look = async (role: string) => {
    state.files = [file('people.db')];
    const view = await show(log, '/shared/spc_1', role);
    await view.user.click(await screen.findByRole('button', { name: 'Open people.db' }));
    await screen.findByText('A statement');
    const { EditorView } = await import('@codemirror/view');
    const host = [...document.querySelectorAll('*')].find((one) => one.shadowRoot)!;
    const at = EditorView.findFromDOM(host.shadowRoot!.querySelector<HTMLElement>('.cm-editor')!)!;
    const type = (text: string) =>
      act(() => at.dispatch({ changes: { from: 0, to: at.state.doc.length, insert: text } }));
    return { ...view, type };
  };

  test('is read, with what was cut said; names of columns may be the same', async () => {
    state.rows = () => ({
      columns: ['n', 'n', '__proto__'],
      rows: [
        [1, null, { $blob: 'AAAA' }],
        ['1', '9007199254740993', '<b>'],
      ],
      truncated: true,
      version: 3,
    });
    const { user, type } = await look('reader');
    // Nothing is sent by typing.
    type('SELECT n, n FROM t');
    expect(fake.asked.filter((one) => one.path.includes('/sql/'))).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Read' }));
    await screen.findByText(/The first 2 rows, from version 3\. There are more: an answer ends at/);
    const table = screen.getByRole('table', { name: 'Answer' });
    expect(within(table).getAllByRole('columnheader', { name: 'n' })).toHaveLength(2);
    within(table).getByText('no value');
    within(table).getByText('bytes, 3 bytes');
    within(table).getByText('<b>');
    type('SELECT 2');
    await screen.findByText(/answer of an earlier statement/);
    expect(screen.queryByRole('button', { name: 'Run as a change' })).toBeNull();
    expect(JSON.stringify(window.history.state) + window.location.href).not.toContain('SELECT');
    await accessible();
  });

  test('as a change, on the version that is shown, after a question', async () => {
    const { user, type } = await look('developer');
    type('DELETE FROM t');
    await user.click(screen.getByRole('button', { name: 'Run as a change' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Version 3 is kept');
    expect(writes()).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Run and save version 4' }));
    await screen.findByText(/Version 4 is saved/);
    expect(body(writes()[0])).toEqual({
      file: expect.stringMatching(/^fil_/),
      base: 3,
      statements: [{ sql: 'DELETE FROM t' }],
    });
  });

  test('a lost answer is sent again under the same key, so that it is not run twice', async () => {
    let first = true;
    state.instead = (one) => {
      if (!one.path.endsWith('/sql/exec') || !first) return undefined;
      first = false;
      return failure(503, 'store_unavailable', { store: 'object' });
    };
    const { user, type } = await look('developer');
    type('DELETE FROM t');
    await user.click(screen.getByRole('button', { name: 'Run as a change' }));
    await user.click(await screen.findByRole('button', { name: 'Run and save version 4' }));
    await screen.findByText(/The object store does not answer/);
    await user.click(screen.getByRole('button', { name: 'Run and save version 4' }));
    await screen.findByText(/Version 4 is saved/);
    const [one, two] = writes().map((each) => each.headers.get('Idempotency-Key'));
    expect(one).toBeTruthy();
    expect(two).toBe(one);
  });

  test.each([
    ['not_allowed', /outside what is allowed/],
    ['several', /exactly one statement/],
    ['wrong', /cannot be run/],
    ['columns', /more than 100 columns/],
    // The server says it of a statement, and of a value that is too long for SQLite.
    ['too_long', /The statement, or a value that it reads or makes, is too long/],
    ['of_tomorrow', /This query is not allowed/],
  ])('a refusal: %s', async (reason, words) => {
    state.rows = () => failure(400, 'sql_refused', { reason });
    const { user, type } = await look('reader');
    type('PRAGMA x');
    await user.click(screen.getByRole('button', { name: 'Read' }));
    await screen.findByText(words);
  });
});

test('a group says which shared spaces it reads and writes', async () => {
  state.shared = [
    sharedSpace({ read: ['grp_1', 'grp_2'], write: ['grp_1'] }),
    sharedSpace({ id: 'spc_2', name: 'For all' }),
    sharedSpace({ id: 'spc_3', name: 'Of others', read: ['grp_2'], write: [] }),
  ];
  await show(log, '/groups/grp_1', 'reader');
  await screen.findByRole('link', { name: 'Shared space: Handbook' });
  await screen.findByRole('link', { name: 'Shared space: For all' });
  expect(screen.queryByRole('link', { name: /Of others/ })).toBeNull();
});
