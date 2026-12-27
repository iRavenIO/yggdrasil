// @vitest-environment jsdom
// The name of the object is the heading, the trail is above, the id is one click away, and another
// object is shown by its name.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';

import { at, heimdall } from '../test/fake';
import { accessible, around, json, show } from '../test/render';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const group = { id: 'grp_1', name: 'Claims team', members: 2 };
const catalogue = () => [
  http.get(at('/huginn/v1/admin/names'), () =>
    json({
      names: [{ id: 'nam_1', name: 'fast', policy: 'priority', visible_to: ['grp_1', 'grp_x'] }],
    }),
  ),
  http.get(at('/heimdall/v1/groups'), () => json({ groups: [group] })),
  http.get(at('/huginn/v1/admin/models'), () => json({ models: [] })),
];

test('the console is compact', () => {
  const page = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
  expect(page).toContain('<html lang="en" data-density="compact">');
});

describe('names in place of ids', () => {
  test('a list says the groups by name, and says of an unknown one that its name is not known', async () => {
    server.use(...around(), ...catalogue());
    await show(log, '/names', 'admin');
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('Claims team, grp_x (name not known)')).toBeTruthy();
    await accessible();
  });
});

describe('the heading of an object', () => {
  test('is its name, under the trail, with its id one click away', async () => {
    server.use(
      ...around(),
      http.get(at('/heimdall/v1/groups'), () => json({ groups: [group] })),
      http.get(at('/heimdall/v1/users'), () => json({ users: [], next_cursor: null })),
      http.get(at('/huginn/v1/admin/ceilings'), () => json({ ceilings: [] })),
      http.get(at('/huginn/v1/admin/names'), () => json({ names: [] })),
    );
    const { user } = await show(log, '/groups/grp_1', 'admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'Claims team' })).toBeTruthy();
    const trail = screen.getByRole('navigation', { name: 'Trail' });
    // The place and its list, and no tabs: the trail says where one is.
    expect(
      within(trail)
        .getAllByRole('link')
        .map((one) => [one.textContent, one.getAttribute('href')]),
    ).toEqual([
      ['People', '/console/members'],
      ['Groups', '/console/groups'],
    ]);
    expect(screen.getByText('2 members')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copy the id' }));
    expect(await navigator.clipboard.readText()).toBe('grp_1');
    await accessible();
  });
});
