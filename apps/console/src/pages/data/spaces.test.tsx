// @vitest-environment jsdom
// The users' spaces by size.
import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

let queries: string[];
let answer: (query: URLSearchParams) => Response;
const row = (user: string) => ({ user, files: 3, bytes: 2_000_000, changed_at: null });

beforeEach(() => {
  queries = [];
  answer = (query) =>
    json(
      query.get('cursor')
        ? { spaces: [row('usr_2')], next_cursor: null }
        : { spaces: [row('usr_1')], next_cursor: 'c2' },
    );
  server.use(
    ...around(),
    http.get(at('/muninn/v1/admin/spaces'), ({ request }) => {
      const url = new URL(request.url);
      queries.push(url.search);
      return answer(url.searchParams);
    }),
    http.get(at('/heimdall/v1/users/:id'), () => failure(404, 'not_found')),
  );
});
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});

describe('the spaces of users', () => {
  test('are shown by size, with numbers only, a page at a time', async () => {
    const { user } = await show(log, '/spaces', 'reader');
    const link = await screen.findByRole('link', { name: 'usr_1' });
    expect(link.getAttribute('href')).toBe('/console/spaces/usr_1');
    screen.getByText('2 MB');
    expect(queries).toEqual(['?sort=bytes']);
    await accessible();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByRole('link', { name: 'usr_2' });
    expect(queries.at(-1)).toBe('?sort=bytes&cursor=c2');
    await user.click(screen.getByRole('combobox', { name: 'Order' }));
    await user.click(await screen.findByRole('option', { name: 'Most files first' }));
    await waitFor(() => expect(queries.at(-1)).toBe('?sort=files'));
  });

  test('a count that the release before did not write is said', async () => {
    answer = () => json({ spaces: [{ ...row('usr_1'), files: null }], next_cursor: null });
    await show(log, '/spaces', 'reader');
    await screen.findByText('Not counted yet');
  });

  test('none, and a failed read, are said', async () => {
    answer = () => failure(500, 'internal_error');
    const { user } = await show(log, '/spaces', 'admin');
    await screen.findByRole('alert');
    answer = () => json({ spaces: [], next_cursor: null });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('No spaces yet');
  });
});
