// @vitest-environment jsdom
// One user's space: nothing of its content is asked for before the member opens it, and nothing of it
// is left behind.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { heimdall } from '../../test/fake';
import { file, muninn } from '../../test/muninn';
import type { Asked } from '../../test/muninn';
import { accessible, around, failure, json, show } from '../../test/render';
import { plain } from './names';

const { server, log } = heimdall();
const fake = muninn(server);
const { state } = fake;

/** What was handed to the browser to save. */
const saved: { name: string; type: string; text: string }[] = [];
const blobs = new Map<string, Blob>();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  URL.createObjectURL = (blob) => {
    const url = `blob:made/${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href)!;
    const entry = { name: this.download, type: blob.type, text: '' };
    saved.push(entry);
    void blob.text().then((text) => (entry.text = text));
  });
});
beforeEach(() => {
  window.sessionStorage.clear();
  saved.length = 0;
  Object.assign(log, { renewals: [], revoked: [], issued: [], expiresIn: 600, next: 1 });
  server.use(...around());
  fake.start();
});
afterEach(() => server.resetHandlers());
afterAll(() => {
  server.close();
  vi.restoreAllMocks();
});

const main = () => screen.getByRole('main');
const gate = () => {
  let open = () => {};
  const shut = new Promise<void>((resolve) => (open = resolve));
  return { shut, open };
};
/** Every answer that is on its way has come. */
const settled = (client: Awaited<ReturnType<typeof show>>['client']) =>
  waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(main().querySelector('[aria-busy="true"]')).toBeNull();
  });

const opened = async (role = 'owner') => {
  const view = await show(log, '/spaces/usr_9', role);
  await view.user.click(await screen.findByRole('button', { name: 'Open the files' }));
  return view;
};
const list = () => screen.findByRole('table', { name: /files|trash/i });
const lists = () => fake.content().filter((one) => one.path.endsWith('/files'));

describe('before the files are opened', () => {
  test('the numbers and the warning are shown, and nothing of the content is asked for', async () => {
    const { client } = await show(log, '/spaces/usr_9', 'owner');
    await screen.findByRole('heading', { level: 1, name: 'Space of Ines Duarte' });
    await screen.findByRole('button', { name: 'Open the files' });
    expect(main().textContent).toContain('Opening this is recorded, and the user will see it');
    expect(main().textContent).toContain('2 MB of 1.1 GB');
    await settled(client);
    expect(fake.content()).toEqual([]);
    expect(fake.asked.map((one) => one.path).sort()).toEqual([
      '/muninn/v1/spaces/usr_9',
      '/odin/v1/settings/muninn.members.access',
    ]);
    await accessible();
  });

  test.each(['admin', 'developer', 'reader'])('the role %s sees numbers only', async (role) => {
    const { client } = await show(log, '/spaces/usr_9', role);
    await screen.findByText(/The role Owner may open/);
    expect(main().textContent).toContain('2 MB of 1.1 GB');
    await settled(client);
    expect(within(main()).queryByRole('button', { name: /open/i })).toBeNull();
    expect(within(main()).queryByRole('textbox')).toBeNull();
    // Not even how members may open spaces.
    expect(fake.asked.map((one) => one.path)).toEqual(['/muninn/v1/spaces/usr_9']);
    await accessible();
  });

  test('closed to every member: numbers and why', async () => {
    state.mode = 'never';
    const { client } = await show(log, '/spaces/usr_9', 'owner');
    await screen.findByText(/closed to every member/);
    await settled(client);
    expect(within(main()).queryByRole('button', { name: /open the files/i })).toBeNull();
    expect(fake.content()).toEqual([]);
  });

  test.each([
    ['cannot be read', undefined],
    ['is a word of a newer server', 'on_mondays'],
    ['is no word', { toString: 'logged' }],
  ])('how members may open %s: nothing can be opened', async (_, mode) => {
    state.mode = mode;
    const { client } = await show(log, '/spaces/usr_9', 'owner');
    await screen.findByText(/could not be read, so nothing can be opened/);
    await settled(client);
    expect(within(main()).queryByRole('button', { name: /open the files/i })).toBeNull();
    expect(fake.content()).toEqual([]);
  });

  test.each([
    ['/spaces/usr_1', /your own space/],
    ['/spaces/me', /names no user/],
    ['/spaces/spc_1', /names no user/],
    ['/spaces/usr_9%2Ffiles', /names no user/],
    // A look would make a space, or be of another kind.
  ])('at %s nothing is asked', async (path, words) => {
    const { client } = await show(log, path, 'owner');
    await screen.findByText(words);
    await settled(client);
    expect(fake.asked).toEqual([]);
  });

  test('a space that is not there: every cause the server keeps apart from none', async () => {
    state.instead = (one) =>
      one.path === '/muninn/v1/spaces/usr_9' ? failure(404, 'space_not_found') : undefined;
    const { client } = await show(log, '/spaces/usr_9', 'owner');
    await screen.findByText(/has not used a space yet, or/);
    await settled(client);
    expect(within(main()).queryByRole('button', { name: /open the files/i })).toBeNull();
    expect(fake.content()).toEqual([]);
  });

  test('a store that does not answer is named', async () => {
    state.instead = () => failure(503, 'store_unavailable', { store: 'object' });
    await show(log, '/spaces/usr_9', 'owner');
    await screen.findByText(/The object store does not answer/);
  });

  test('a space over its limit, and one without a file', async () => {
    Object.assign(state.numbers, { bytes: 3_000, limit_bytes: 2_000, files: 0, changed_at: null });
    await show(log, '/spaces/usr_9', 'reader');
    await screen.findByText(/more than the limit of 2 kB/);
    expect(main().textContent).toContain('No file is there');
  });
});

describe('with the consent of the user', () => {
  beforeEach(() => {
    state.mode = 'consent';
  });

  test('the member asks with a reason; the state of the request is said', async () => {
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.type(await screen.findByRole('textbox', { name: 'Why you ask' }), 'Your ticket 7');
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    await screen.findByText(/The user has not answered yet/);
    const ask = fake.asked.find(
      (one) => one.method === 'POST' && one.path.endsWith('/access/requests'),
    )!;
    expect(JSON.parse(ask.body)).toEqual({ reason: 'Your ticket 7' });
    expect(fake.content()).toEqual([]);
    await accessible();
  });

  test('an empty reason and one that is too long send nothing', async () => {
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    const field = await screen.findByRole('textbox', { name: 'Why you ask' });
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    // 500 characters, as the server counts them, are allowed.
    fireEvent.change(field, { target: { value: '😀'.repeat(501) } });
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    await screen.findByText(/at most 500 characters/);
    expect(fake.asked.filter((one) => one.method === 'POST')).toEqual([]);
    fireEvent.change(field, { target: { value: '😀'.repeat(500) } });
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    await screen.findByText(/The user has not answered yet/);
  });

  test('after a no the page says when it can be asked again', async () => {
    state.instead = (one) =>
      one.method === 'POST' ? failure(429, 'rate_limited', { retry_after: 7200 }) : undefined;
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.type(await screen.findByRole('textbox', { name: 'Why you ask' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    await screen.findByText('The user said no. You can ask again in 2 hours.');
  });

  const stands = (request: object) => {
    state.instead = (one) =>
      one.method === 'GET' && one.path.endsWith('/access/requests') ? json({ request }) : undefined;
  };
  const request = (over: object) => ({
    state: 'asked',
    asked_at: '2026-12-20T10:00:00Z',
    until: null,
    retry_after: 0,
    ...over,
  });

  test.each([
    [{ state: 'asked' }, /has not answered yet/],
    [{ state: 'granted', until: '2999-01-01T00:00:00Z' }, /has said yes, until/],
    [{ state: 'refused', retry_after: 7200 }, /You can ask again in 2 hours/],
  ])('an earlier request that is %o is said, without a form', async (over, words) => {
    stands(request(over));
    await show(log, '/spaces/usr_9', 'owner');
    await screen.findByText(words);
    expect(screen.queryByRole('textbox', { name: 'Why you ask' })).toBeNull();
    screen.getByRole('button', { name: 'Look again' });
    expect(fake.content()).toEqual([]);
  });

  test.each([{ state: 'refused' }, { state: 'ended' }])(
    'after %o, with no time to wait, the member may ask again',
    async (over) => {
      stands(request(over));
      await show(log, '/spaces/usr_9', 'owner');
      await screen.findByRole('textbox', { name: 'Why you ask' });
    },
  );

  test('a failed look again keeps the newest state that was read', async () => {
    let reads = 0;
    state.instead = (one) => {
      if (one.method !== 'GET' || !one.path.endsWith('/access/requests')) return undefined;
      reads += 1;
      if (reads === 1) return json({ request: null });
      if (reads === 2)
        return json({ request: request({ state: 'granted', until: '2999-01-01T00:00:00Z' }) });
      return failure(500, 'internal_error');
    };
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.type(await screen.findByRole('textbox', { name: 'Why you ask' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Ask the user' }));
    await screen.findByText(/has said yes, until/);
    await user.click(screen.getByRole('button', { name: 'Look again' }));
    await screen.findByText('The state of your request could not be read.');
    screen.getByText(/has said yes, until/);
  });

  test('a consent that ended, heard by the facts of a file, closes what was opened', async () => {
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.click(await screen.findByRole('button', { name: /if the user has said yes/ }));
    await screen.findByRole('button', { name: 'Open todo.md' });
    state.instead = (one) =>
      one.path.endsWith('/facts') ? failure(403, 'consent_needed') : undefined;
    await user.type(screen.getByRole('textbox', { name: 'File id' }), 'fil_1{Enter}');
    await screen.findByText(/has not said yes, or the yes has ended/);
    expect(main().textContent).not.toContain('todo.md');
  });

  test('the facts of a file are found by its id, by a press only', async () => {
    state.mode = 'logged';
    state.instead = (one) =>
      one.path.endsWith('/facts') ? json(file('notes/todo.md', { version: 7 })) : undefined;
    const { user } = await opened();
    expect(fake.asked.filter((one) => one.path.endsWith('/facts'))).toEqual([]);
    await user.type(screen.getByRole('textbox', { name: 'File id' }), 'fil_1{Enter}');
    await screen.findByText('notes/todo.md');
    expect(fake.asked.filter((one) => one.path.endsWith('/facts')).map((one) => one.path)).toEqual([
      '/muninn/v1/spaces/usr_9/files/fil_1/facts',
    ]);
  });

  test('without a yes nothing opens, and the page says so', async () => {
    state.instead = (one) =>
      one.path.endsWith('/files') ? failure(403, 'consent_needed') : undefined;
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.click(await screen.findByRole('button', { name: /if the user has said yes/ }));
    await screen.findByText(/has not said yes, or the yes has ended/);
    expect(screen.queryByRole('table')).toBeNull();
    screen.getByRole('textbox', { name: 'Why you ask' });
  });

  test('a yes that ends during the look takes everything away', async () => {
    const { user } = await show(log, '/spaces/usr_9', 'owner');
    await user.click(await screen.findByRole('button', { name: /if the user has said yes/ }));
    await user.click(await screen.findByRole('button', { name: 'Open todo.md' }));
    await user.click(await screen.findByRole('button', { name: 'Show the text' }));
    await screen.findByText(/All of version 3/);
    state.instead = (one) =>
      one.path.includes('/files/') ? failure(403, 'consent_needed') : undefined;
    await user.click(screen.getByRole('button', { name: 'Show the versions' }));
    await screen.findByText(/has not said yes, or the yes has ended/);
    expect(main().textContent).not.toContain('todo.md');
    // Nor is it there while the next look waits for its first answer.
    const slow = gate();
    state.instead = async (one) => {
      if (one.path.endsWith('/files')) await slow.shut;
      return undefined;
    };
    await user.click(screen.getByRole('button', { name: /if the user has said yes/ }));
    await screen.findByRole('heading', { name: 'All files' });
    expect(main().textContent).not.toContain('todo.md');
    slow.open();
    await screen.findByRole('button', { name: 'Open todo.md' });
  });
});

describe('a look that the server ends', () => {
  test.each([
    [403, 'consent_needed', /has not said yes, or the yes has ended/],
    [403, 'content_closed', /files of users are closed to every member/],
    [403, 'forbidden', /may not open these files any more/],
    [404, 'space_not_found', /not there any more, or you may not see it/],
  ])('%i %s takes everything away, from a list and from a file', async (status, code, words) => {
    const { user } = await opened();
    await list();
    state.instead = (one) => (one.path.endsWith('/usr_9') ? undefined : failure(status, code));
    await user.click(screen.getByRole('button', { name: 'Read again' }));
    await screen.findByText(words);
    expect(screen.queryByRole('button', { name: 'Read again' })).toBeNull();
    state.instead = undefined;
    await user.click(screen.getByRole('button', { name: 'Open the files' }));
    await user.click(await screen.findByRole('button', { name: 'Open todo.md' }));
    state.instead = (one) => (one.path.endsWith('/usr_9') ? undefined : failure(status, code));
    await user.click(await screen.findByRole('button', { name: 'Show the text' }));
    await screen.findByText(words);
    expect(main().textContent).not.toContain('todo.md');
  });
});

describe('the files', () => {
  test('a step in the history of a look before leads to no place of this one', async () => {
    state.files = [file('a/one.md'), file('b/two.md')];
    const { user } = await opened();
    await user.click(await screen.findByRole('button', { name: 'Folder a/' }));
    await screen.findByRole('heading', { name: /begins with a\// });
    await user.click(screen.getByRole('button', { name: 'Close the files' }));
    await user.click(await screen.findByRole('button', { name: 'Open the files' }));
    await user.click(await screen.findByRole('button', { name: 'Folder b/' }));
    await screen.findByRole('heading', { name: /begins with b\// });
    // The step behind this one was made by the first look, for its folder a/.
    act(() => window.history.back());
    await screen.findByRole('heading', { name: 'All files' });
  });

  test('one page is asked for; what is read is said', async () => {
    state.files = Array.from({ length: 250 }, (_, n) =>
      file(`f${String(n).padStart(3, '0')}.txt`, { id: `fil_n${n}` }),
    );
    const { user, client } = await opened();
    await list();
    expect(lists().map((one) => one.query.toString())).toEqual(['limit=100']);
    screen.getByText(/The first 100 files\. There are more/);
    expect(document.activeElement?.textContent).toBe('All files');
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText(/The first 200 files\. There are more/);
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText(/250 files in all\./);
    expect(lists()).toHaveLength(3);
    await settled(client);
    await accessible();
  });

  test('a look that nobody asked for is not made: another window, the network', async () => {
    const { client } = await opened();
    await list();
    act(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('offline'));
      window.dispatchEvent(new Event('online'));
    });
    await settled(client);
    expect(lists()).toHaveLength(1);
  });

  test('a folder is a place, "back" leads out of it, and no name is in the address', async () => {
    state.files = [file('notes/2026/plan.md'), file('notes/x.md'), file('todo.md')];
    const { user, client } = await opened();
    await list();
    const first = screen.getAllByRole('button', { name: 'Folder notes/' })[0]!;
    await user.click(first);
    await screen.findByRole('heading', { name: /begins with notes\// });
    await waitFor(() => expect(screen.queryByText('todo.md')).toBeNull());
    await screen.findByRole('button', { name: 'Folder notes/2026/' });
    expect(lists().at(-1)!.query.get('prefix')).toBe('notes/');
    expect(document.activeElement?.textContent).toMatch(/begins with notes\//);
    expect(window.location.href).not.toContain('notes');
    expect(JSON.stringify(window.history.state)).not.toContain('notes');
    const before = lists().length;
    act(() => window.history.back());
    await screen.findByRole('heading', { name: 'All files' });
    await screen.findByRole('button', { name: 'Open todo.md' });
    await settled(client);
    // What was read a moment ago is not read, and not recorded, again.
    expect(lists()).toHaveLength(before);
  });

  test('back from a file, the focus is at the file again', async () => {
    const { user } = await opened();
    await user.click(await screen.findByRole('button', { name: 'Open todo.md' }));
    await screen.findByRole('heading', { name: 'todo.md' });
    expect(document.activeElement?.textContent).toBe('todo.md');
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open todo.md' })),
    );
  });

  test('an answer that comes late is not shown under another place', async () => {
    state.files = [file('a/one.md'), file('b/two.md')];
    const slow = gate();
    const { user } = await opened();
    await list();
    state.instead = async (one) => {
      if (one.query.get('prefix') === 'a/') await slow.shut;
      return undefined;
    };
    await user.click(screen.getByRole('button', { name: 'Folder a/' }));
    await screen.findByRole('heading', { name: /begins with a\// });
    // While it loads, nothing of the place before stands there.
    expect(screen.queryByRole('button', { name: 'Open b/two.md' })).toBeNull();
    const field = screen.getByRole('textbox', { name: 'The path begins with' });
    await user.clear(field);
    await user.type(field, 'b/{Enter}');
    await screen.findByRole('button', { name: 'Open b/two.md' });
    await act(async () => slow.open());
    expect(screen.queryByRole('button', { name: 'Open a/one.md' })).toBeNull();
    screen.getByRole('heading', { name: /begins with b\// });
  });

  test('typing asks nothing; the kind and the trash are asked for as the server names them', async () => {
    state.files.push(file('old.md', { deleted_at: '2026-12-03T10:00:00.000Z' }));
    const { user } = await opened();
    await list();
    await user.type(screen.getByRole('textbox', { name: 'The path begins with' }), 'not');
    expect(lists()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Show' }));
    await waitFor(() => expect(lists().at(-1)!.query.get('prefix')).toBe('not'));
    await user.click(screen.getByRole('combobox', { name: 'Kind' }));
    await user.click(await screen.findByRole('option', { name: 'Table' }));
    await screen.findByText('No file matches');
    expect(lists().at(-1)!.query.toString()).toBe('prefix=not&kind=table&limit=100');
    await user.click(screen.getByRole('button', { name: 'All files' }));
    await screen.findByRole('heading', { name: 'All files' });
    await user.click(screen.getByRole('combobox', { name: 'Where' }));
    await user.click(await screen.findByRole('option', { name: 'Trash' }));
    await screen.findByRole('button', { name: 'Open old.md' });
    expect(lists().at(-1)!.query.get('trash')).toBe('1');
  });

  test('an empty space, and an empty trash', async () => {
    state.files = [];
    const { user } = await opened();
    await screen.findByText('There are no files here');
    await user.click(screen.getByRole('combobox', { name: 'Where' }));
    await user.click(await screen.findByRole('option', { name: 'Trash' }));
    await screen.findByText('The trash is empty');
  });

  test('a page that fails leaves what was read, says which store, and is asked for again', async () => {
    state.files = Array.from({ length: 150 }, (_, n) => file(`f${n}.txt`, { id: `fil_n${n}` }));
    const { user } = await opened();
    await list();
    state.instead = (one) =>
      one.query.has('after') ? failure(503, 'store_unavailable', { store: 'object' }) : undefined;
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText(/The object store does not answer/);
    screen.getByRole('table', { name: 'All files' });
    state.instead = undefined;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/^150 files/);
    expect(lists().map((one) => one.query.get('after'))).toEqual([null, '100', '100']);
  });

  test('leaving the page forgets what was read', async () => {
    const { user, client } = await opened();
    await screen.findByRole('button', { name: 'Open todo.md' });
    await user.click(screen.getByRole('button', { name: 'Close the files' }));
    const slow = gate();
    state.instead = async (one) => {
      if (one.path.endsWith('/files')) await slow.shut;
      return undefined;
    };
    await user.click(await screen.findByRole('button', { name: 'Open the files' }));
    await screen.findByRole('heading', { name: 'All files' });
    expect(main().textContent).not.toContain('todo.md');
    slow.open();
    await screen.findByRole('button', { name: 'Open todo.md' });
    expect(lists()).toHaveLength(2);
    const people = { name: 'People' };
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', people),
    );
    await screen.findByRole('heading', { level: 1, name: 'Members' });
    act(() => window.history.back());
    // Back at the space, the files are closed.
    await screen.findByRole('button', { name: 'Open the files' });
    await settled(client);
    expect(main().textContent).not.toContain('todo.md');
    expect(lists()).toHaveLength(2);
  });
});

describe('names that strangers wrote', () => {
  const names = [
    '<img src=x onerror=alert(1)>.md',
    '__proto__',
    'constructor',
    'evil\u202Etxt.exe',
    'javascript:alert(1)',
    'https://evil.test/x.md',
    '$t(common.copy) {{name}}.md',
    'שלום.md',
    `${'long'.repeat(60)}.md`,
  ];

  test('are text: no picture, no link, no lost row', async () => {
    state.files = names.map((path, n) => file(path, { id: `fil_n${n}` }));
    const { user } = await opened();
    const table = await list();
    expect(within(table).getAllByRole('row')).toHaveLength(names.length + 1);
    for (const path of ['<img src=x onerror=alert(1)>.md', '__proto__', 'constructor'])
      within(table).getByRole('button', { name: `Open ${path}` });
    within(table).getByRole('button', { name: 'Open evil[U+202E]txt.exe' });
    within(table).getByRole('button', { name: 'Open $t(common.copy) {{name}}.md' });
    expect(main().querySelector('img')).toBeNull();
    expect(within(table).queryByRole('link')).toBeNull();
    // What looks like an address is a folder in a file's path.
    await user.click(within(table).getByRole('button', { name: 'Folder https:/' }));
    await screen.findByRole('heading', { name: /begins with https:\// });
    await user.click(screen.getByRole('button', { name: 'All files' }));
    await user.click(await screen.findByRole('button', { name: 'Open __proto__' }));
    await screen.findByRole('heading', { name: '__proto__' });
    expect(main().querySelector('a[href*="evil"], a[href^="javascript"]')).toBeNull();
    await accessible();
  });
});

describe('one file', () => {
  const look = async (one: ReturnType<typeof file>, content?: Uint8Array | string) => {
    state.files = [one];
    if (content !== undefined) state.content[one.id] = content;
    const view = await opened();
    const name = `Open ${plain(one.path)}`;
    await view.user.click(await screen.findByRole('button', { name }));
    await screen.findByRole('button', { name: 'Back to the list' });
    return view;
  };
  const reads = () => fake.content().filter((one) => one.path.includes('/files/'));

  test('its facts come from the list; its content waits for a press', async () => {
    const { client } = await look(file('todo.md', { changed_by: 'key:key_7', tags: ['<b>x</b>'] }));
    expect(main().textContent).toContain('<b>x</b>');
    expect(main().textContent).toContain('the key key_7');
    await settled(client);
    expect(reads()).toEqual([]);
    // It may be looked at, not changed.
    expect(within(main()).queryByRole('button', { name: /edit|trash|rename/i })).toBeNull();
  });

  test('the text of the version that is shown, at most its beginning', async () => {
    const one = file('todo.md', { size: 400_000 });
    const { user } = await look(one, 'é'.repeat(200_000));
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await screen.findByText(/The first 262.1 kB of 400 kB of version 3/);
    expect(reads()).toHaveLength(1);
    expect(reads()[0]!.headers.get('Range')).toBe('bytes=0-262143');
    expect(reads()[0]!.query.get('version')).toBe('3');
  });

  test('a text that is no UTF-8 is not shown as something else', async () => {
    const { user } = await look(file('x.txt'), new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x42]));
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await screen.findByText(/not text in UTF-8/);
  });

  test('an empty file is known to be empty: nothing is asked and nothing recorded', async () => {
    const { user } = await look(file('x.txt', { size: 0 }));
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await screen.findByText('The file is empty.');
    expect(reads()).toEqual([]);
  });

  test('a download is saved under a clean name and as no type a browser opens', async () => {
    const { user } = await look(file('a/../evil\u202Egpj.html', { kind: 'blob' }), '<h1>');
    expect(screen.queryByRole('button', { name: 'Show the text' })).toBeNull();
    state.files[0]!.size = 4;
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    await user.click(await screen.findByRole('button', { name: 'Read again' }));
    await waitFor(() => expect(lists()).toHaveLength(2));
    await user.click(await screen.findByRole('button', { name: /^Open a/ }));
    await user.click(screen.getByRole('button', { name: /^Download/ }));
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(() => expect(saved[0]!.text).toBe('<h1>'));
    expect(saved[0]).toMatchObject({ name: 'evilgpj.html', type: 'application/octet-stream' });
    await screen.findByText(/evilgpj.html/);
    expect(reads()[0]!.query.get('version')).toBe('3');
  });

  test('a download that is shorter than the file is not saved', async () => {
    const { user } = await look(file('x.txt', { size: 5_000 }), 'half');
    await user.click(screen.getByRole('button', { name: /^Download/ }));
    await screen.findByText(/broken off/);
    expect(saved).toEqual([]);
  });

  test('a file too large for the memory of a page is not offered', async () => {
    await look(file('film.bin', { kind: 'blob', size: 2_000_000_000 }));
    expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull();
    screen.getByText(/too large to pass through this page/);
  });

  test('the versions, newest first, when they are asked for', async () => {
    state.versions = [1, 2, 3].map((version) => ({
      version,
      size: version,
      at: '2026-12-01T10:00:00.000Z',
      author: 'muninn',
      commit: version,
    }));
    const { user } = await look(file('todo.md'));
    await user.click(screen.getByRole('button', { name: 'Show the versions' }));
    const table = await screen.findByRole('table', { name: 'Versions' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent![0])).toEqual(['3', '2', '1']);
    expect(rows[0]!.textContent).toContain('Muninn itself');
    expect(within(table).queryByRole('button', { name: /newest/ })).toBeNull();
    await user.click(within(table).getByRole('button', { name: 'Download version 1' }));
    await screen.findByText(/broken off/);
    expect(reads().at(-1)!.query.get('version')).toBe('1');
    await accessible();
  });

  test('a file that is gone says so', async () => {
    const { user } = await look(file('todo.md'));
    state.files = [];
    await user.click(screen.getByRole('button', { name: 'Show the text' }));
    await screen.findByText(/This file or this version is not there any more/);
  });

  test('the same press twice asks once, and an answer after leaving is dropped', async () => {
    const slow = gate();
    const { user } = await look(file('todo.md'));
    state.instead = async (one) => {
      if (one.path.includes('/files/')) await slow.shut;
      return undefined;
    };
    await user.dblClick(screen.getByRole('button', { name: 'Show the text' }));
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    await act(async () => slow.open());
    expect(reads()).toHaveLength(1);
    expect(screen.queryByText(/All of version/)).toBeNull();
  });
});

describe('a table', () => {
  const odd = 'we"ird; DROP TABLE x; --';
  const column = (name: string) => ({ name, type: 'TEXT', notnull: false, pk: 0, default: null });
  const db = file('people.db', { version: 7 });
  const open = async () => {
    state.files = [db];
    const view = await opened();
    await view.user.click(await screen.findByRole('button', { name: 'Open people.db' }));
    await view.user.click(await screen.findByRole('button', { name: 'Show the tables' }));
    return view;
  };
  const queries = () =>
    fake.asked
      .filter((one) => one.path.endsWith('/sql/query'))
      .map((one) => JSON.parse(one.body) as { sql: string; version: number; params: unknown[] });
  /** An answer with the three things that are asked for each column. */
  const cells = (...row: [string, unknown, number | null][]) => row.flat();

  test('its rows a page at a time, bound to one version, with each name in quotes', async () => {
    state.schema = {
      user_version: 0,
      tables: [{ name: odd, columns: [column('__proto__'), column(odd)], indexes: [] }],
    };
    state.rows = ({ params }) => ({
      columns: ['a', 'b', 'c', 'd', 'e', 'f'],
      rows: Array.from({ length: params![1] === 0 ? 101 : 1 }, (_, n) =>
        cells(['text', `row ${Number(params![1]) + n + 1}`, 5], ['null', null, null]),
      ),
      truncated: false,
      version: 7,
    });
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: `Rows of ${odd}` }));
    await screen.findByText(/Rows 1 to 100 of version 7\. There are more/);
    const [asked] = queries();
    expect(asked!.version).toBe(7);
    expect(asked!.params).toEqual([101, 0]);
    expect(asked!.sql).toContain('"we""ird; DROP TABLE x; --"');
    expect(asked!.sql).toMatch(/FROM "we""ird; DROP TABLE x; --" LIMIT \? OFFSET \?$/);
    const table = screen.getByRole('table', { name: `Rows of ${odd}` });
    within(table).getByRole('columnheader', { name: '__proto__' });
    within(table).getByText('row 1');
    expect(within(table).getAllByText('no value').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Next rows' }));
    await screen.findByText(/Rows 101 to 101 of version 7\. There are no more/);
    expect(queries()[1]!.params).toEqual([101, 100]);
    expect(screen.queryByRole('button', { name: 'Next rows' })).toBeNull();
    // Recorded, as everything here.
    expect(fake.asked.filter((one) => one.path.endsWith('/sql/query'))).toHaveLength(2);
    await accessible();
  });

  test('two hundred columns are read thirty at a time', async () => {
    state.schema = {
      user_version: 0,
      tables: [
        {
          name: 'wide',
          columns: Array.from({ length: 200 }, (_, n) => column(`c${n}`)),
          indexes: [],
        },
      ],
    };
    state.rows = ({ sql }) => {
      const count = sql.match(/octet_length\(/g)!.length;
      return {
        columns: Array.from({ length: count * 3 }, () => 'x'),
        rows: [cells(...Array.from({ length: count }, () => ['integer', 1, 1] as never))],
        truncated: false,
        version: 7,
      };
    };
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: 'Rows of wide' }));
    await screen.findByText(/Columns 1 to 30 of 200/);
    expect(queries()[0]!.sql).toContain('"c29"');
    expect(queries()[0]!.sql).not.toContain('"c30"');
    await user.click(screen.getByRole('button', { name: 'Next columns' }));
    await screen.findByText(/Columns 31 to 60 of 200/);
    expect(queries()[1]!.sql).toContain('"c30"');
    expect(within(screen.getByRole('table', { name: 'Rows of wide' })).getAllByRole('columnheader'))
      // The number of the row stands first.
      .toHaveLength(31);
  });

  test('a cell says its kind, and a long one that it is cut', async () => {
    state.schema = {
      user_version: 0,
      tables: [{ name: 't', columns: ['a', 'b', 'c', 'd', 'e'].map(column), indexes: [] }],
    };
    state.rows = () => ({
      columns: [],
      rows: [
        cells(
          ['text', '<script>alert(1)</script>'.padEnd(301, 'x'), 2_000_000],
          ['integer', '9007199254740993', 8],
          ['blob', null, 1_500],
          ['text', 'NULL', 4],
          ['text', '', 0],
        ),
      ],
      truncated: false,
      version: 7,
    });
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: 'Rows of t' }));
    const table = await screen.findByRole('table', { name: 'Rows of t' });
    await within(table).findByText(/<script>alert\(1\)<\/script>x+…/);
    within(table).getByText('cut, 2 MB in all');
    within(table).getByText('9007199254740993');
    within(table).getByText('bytes, 1.5 kB');
    within(table).getByText('NULL');
    within(table).getByText('empty text');
    expect(main().querySelector('script')).toBeNull();
  });

  test.each([
    [failure(408, 'sql_timeout'), /took longer than this installation allows/],
    [failure(400, 'sql_refused', { reason: 'damaged' }), /not a whole SQLite file/],
    [failure(413, 'file_too_large'), /larger than this installation opens as a table/],
    [failure(429, 'rate_limited', { retry_after: 1, max: 4 }), /Try again after/],
    [failure(503, 'store_unavailable', { reason: 'busy' }), /busy with other statements/],
  ])('a refusal says why (%#)', async (answer, words) => {
    state.instead = (one) => (one.path.endsWith('/sql/schema') ? answer.clone() : undefined);
    await open();
    await screen.findByText(words);
  });

  test('a table that is empty, and a file without one', async () => {
    const { user } = await open();
    await screen.findByText('This file holds no table.');
    state.schema = {
      user_version: 0,
      tables: [{ name: 't', columns: [column('a')], indexes: [] }],
    };
    await user.click(screen.getByRole('button', { name: 'Show the tables' }));
    await user.click(await screen.findByRole('button', { name: 'Rows of t' }));
    await screen.findByText('There are no rows here.');
  });

  test('an answer for the table before is not shown under the next', async () => {
    state.schema = {
      user_version: 0,
      tables: ['one', 'two'].map((name) => ({ name, columns: [column('a')], indexes: [] })),
    };
    const slow = gate();
    state.rows = ({ sql }) => ({
      columns: [],
      rows: [cells(['text', /"one"/.test(sql) ? 'of one' : 'of two', 6])],
      truncated: false,
      version: 7,
    });
    state.instead = async (one: Asked) => {
      if (one.body.includes('one')) await slow.shut;
      return undefined;
    };
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: 'Rows of one' }));
    await user.click(screen.getByRole('button', { name: 'Rows of two' }));
    await screen.findByText('of two');
    await act(async () => slow.open());
    expect(screen.queryByText('of one')).toBeNull();
  });

  test('there is no box for a statement on the file of a user', async () => {
    state.instead = (one) =>
      one.path.endsWith('/sql/schema') ? json({ tables: [], user_version: 0 }) : undefined;
    await open();
    await screen.findByText('This file holds no table.');
    expect(screen.queryByText('A statement')).toBeNull();
  });
});
