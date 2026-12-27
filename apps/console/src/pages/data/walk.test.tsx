// @vitest-environment jsdom
// Every request for something of a user's space is a record that the user sees. So a member walks
// through a space in every way there is, and each step is counted: a press that asks sends one
// request, and all else sends none.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { heimdall } from '../../test/fake';
import { file, muninn } from '../../test/muninn';
import { around, failure, show } from '../../test/render';

const { server, log } = heimdall();
const fake = muninn(server);
const { state } = fake;

// A window so high that a list draws its last row, or no list here would ever reach its end.
const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')!;
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    value: 20_000,
  });
});
beforeEach(() => {
  // The clock goes on by itself, and may be put forward.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.sessionStorage.clear();
  Object.assign(log, { renewals: [], revoked: [], issued: [], expiresIn: 86_400, next: 1 });
  server.use(...around());
  fake.start();
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => {
  server.close();
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', height);
});

const main = () => screen.getByRole('main');
const asked = () => fake.content().length;
const button = (name: string | RegExp) => within(main()).queryAllByRole('button', { name })[0];
const quiet = () =>
  waitFor(() => expect(main().querySelector('[aria-busy="true"]:not([hidden] *)')).toBeNull());
const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const press = (name: string | RegExp) => {
  const one = button(name);
  if (!one) throw new Error(`there is no button ${String(name)}`);
  fireEvent.click(one);
};
const open = async () => {
  const view = await show(log, '/spaces/usr_9', 'owner');
  fireEvent.click(await screen.findByRole('button', { name: 'Open the files' }));
  await waitFor(() => expect(button(/^Open /)).toBeTruthy());
  await quiet();
  expect(asked()).toBe(1);
  return view;
};
const move = async (by: 1 | -1) => {
  const before = window.history.state as unknown;
  act(() => window.history.go(by));
  await waitFor(() => expect(window.history.state).not.toEqual(before));
  await pass(100);
};

const wait = () => pass(26 * 60_000);
const look = async () => {
  act(() => {
    for (const visibility of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: visibility,
      });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
      window.dispatchEvent(new Event('visibilitychange'));
    }
    for (const name of ['blur', 'focus', 'offline', 'online', 'pagehide', 'pageshow'])
      window.dispatchEvent(new Event(name));
  });
  await pass(1_000);
};
const resize = async () => {
  act(() => {
    window.innerWidth = window.innerWidth === 320 ? 1440 : 320;
    window.dispatchEvent(new Event('resize'));
  });
  await pass(1_000);
};
/** To the end of each list and table, as far as it is drawn. */
const scroll = async () => {
  for (const box of main().querySelectorAll('[data-virtual]')) fireEvent.scroll(box);
  await pass(1_000);
};

const many = () => {
  state.files = [
    file('a/b/one.md'),
    file('a/two.md'),
    file('people.db'),
    file('todo.md'),
    ...Array.from({ length: 220 }, (_, n) => file(`z${String(n).padStart(3, '0')}.txt`)),
  ];
  const column = { name: 'c', type: 'TEXT', notnull: false, pk: 0, default: null };
  state.schema = { user_version: 0, tables: [{ name: 't', columns: [column], indexes: [] }] };
};

describe('nothing is asked but by a press', () => {
  test('not on the way back after "Read again" in a folder', async () => {
    many();
    await open();
    press('Folder a/');
    await waitFor(() => expect(asked()).toBe(2));
    await waitFor(() => expect(button('Open a/two.md')).toBeTruthy());
    press('Read again');
    await waitFor(() => expect(asked()).toBe(3));
    await quiet();
    await move(-1);
    await waitFor(() => expect(button('Open todo.md')).toBeTruthy());
    expect(asked()).toBe(3);
    // It is an old answer, and the page says from when.
    expect(main().textContent).toMatch(/Read .+\d\./);
  });

  test('not on the way back after any time', async () => {
    many();
    await open();
    press('Folder a/');
    await waitFor(() => expect(button('Open a/two.md')).toBeTruthy());
    await pass(6 * 60_000);
    await move(-1);
    await waitFor(() => expect(button('Open todo.md')).toBeTruthy());
    expect(asked()).toBe(2);
    await wait();
    await move(1);
    await waitFor(() => expect(button('Open a/two.md')).toBeTruthy());
    expect(asked()).toBe(2);
  });

  test('not for a list that failed: it is said to be not read, with a button', async () => {
    many();
    await open();
    state.instead = () => failure(503, 'store_unavailable', { store: 'object' });
    press('Folder a/');
    await screen.findByText(/The object store does not answer/);
    state.instead = undefined;
    await move(-1);
    await move(1);
    await screen.findByRole('heading', { name: /begins with a\// });
    expect(main().textContent).toContain('This list was not read.');
    expect(asked()).toBe(2);
    press('Try again');
    await waitFor(() => expect(button('Open a/two.md')).toBeTruthy());
    expect(asked()).toBe(3);
  });

  test('not on reaching the end of the list; "Load more" asks', async () => {
    many();
    await open();
    // Else this list would never be at its end, and the test would prove nothing.
    expect(main().querySelectorAll('tbody tr[data-index]')).toHaveLength(100);
    await scroll();
    await scroll();
    expect(asked()).toBe(1);
    press('Load more');
    await screen.findByText(/^The first 200 files/);
    expect(asked()).toBe(2);
  });

  test('not when the numbers are gone and come again', async () => {
    many();
    await open();
    state.instead = (one) =>
      one.path.endsWith('/usr_9') ? failure(404, 'space_not_found') : undefined;
    await look();
    await waitFor(() => expect(button('Open todo.md')).toBeUndefined());
    state.instead = undefined;
    await look();
    await look();
    await pass(1_000);
    expect(asked()).toBe(1);
  });

  test('what was read of a file is there on the way back to it', async () => {
    many();
    await open();
    press('Open todo.md');
    await waitFor(() => expect(button('Show the text')).toBeTruthy());
    press('Show the text');
    await screen.findByText(/All of version 3/);
    await move(-1);
    await wait();
    await move(1);
    await screen.findByText(/All of version 3/);
    expect(main().textContent).toMatch(/Read .+\d\./);
    expect(asked()).toBe(2);
  });
});

/** The same row of numbers for the same seed. */
const numbers = (seed: number) => () => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7fffffff;
  return seed / 0x80000000;
};
const asks = [
  /^Folder /,
  'Read again',
  'Read the list',
  'Load more',
  'Try again',
  'Show the text',
  'Show the versions',
  'Show the tables',
  /^Rows of /,
];

describe('a walk', () => {
  test.each([1, 2, 3, 4, 5, 6])('%i: a press that asks sends one, all else none', async (seed) => {
    many();
    await open();
    const next = numbers(seed * 7_919);
    const walked: string[] = [];
    let [at, top] = [0, 0];
    let expected = 1;
    for (let step = 0; step < 45; step += 1) {
      const ways: [string, () => Promise<void> | void, number][] = [
        ['wait', wait, 0],
        ['tab', look, 0],
        ['size', resize, 0],
        ['scroll', scroll, 0],
      ];
      if (at > 0) for (const twice of ['back', 'back ']) ways.push([twice, () => move(-1), 0]);
      if (at < top) for (const twice of ['on', 'on ']) ways.push([twice, () => move(1), 0]);
      for (const name of asks)
        if (button(name)) ways.push([`press ${String(name)}`, () => press(name), 1]);
      for (const name of ['Open todo.md', 'Open people.db'])
        if (button(name)) ways.push([name, () => press(name), 0]);
      const [name, go, more] = ways[Math.floor(next() * ways.length)]!;
      const fails = more > 0 && next() < 0.25;
      walked.push(fails ? `${name} (fails)` : name);
      state.instead = (one) =>
        fails && !one.path.endsWith('/usr_9')
          ? failure(503, 'store_unavailable', { store: 'object' })
          : undefined;
      await go();
      expected += more;
      if (name.startsWith('back')) at -= 1;
      if (name.startsWith('on')) at += 1;
      if (/Folder|^Open/.test(name)) top = at += 1;
      await waitFor(() => expect(asked(), walked.join(', ')).toBeGreaterThanOrEqual(expected));
      await quiet();
      await pass(200);
      expect(asked(), walked.join(', ')).toBe(expected);
    }
    // A walk that asks for nothing would prove nothing.
    expect(expected).toBeGreaterThan(8);
  });
});
