// @vitest-environment jsdom
// The overview against fake services.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { hourNames, zone } from '../meter/days';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const alert = (key: string, data: object) => ({
  id: `alt_${key}`,
  key,
  product: 'huginn',
  severity: 'critical',
  state: 'open',
  first_at: '2026-12-01T08:00:00Z',
  last_at: '2026-12-01T08:00:00Z',
  count: 1,
  data,
  acknowledged_by: null,
});

const served = (over: { alerts?: object[]; rows?: object[] } = {}) => [
  http.get(at('/odin/v1/alerts'), () => json({ alerts: over.alerts ?? [], next_cursor: null })),
  http.get(at('/huginn/v1/usage'), () =>
    json({
      rows: over.rows ?? [
        { hour: hourNames(zone())(Date.now()), status: 'ok', calls: 7, credits: 2_000_000 },
      ],
    }),
  ),
  http.get(at('/huginn/v1/ceilings'), () => json({ ceilings: [] })),
  http.get(at('/huginn/v1/ceilings/state'), () => json({ cells: [] })),
  http.get(at('/odin/v1/events'), () => json({ events: [], next_cursor: null })),
  ...around(),
];

describe('the overview', () => {
  test('says that all is well, and gives the figures without a week before', async () => {
    server.use(...served());
    await show(log, '/', 'reader');
    expect(await screen.findByRole('heading', { level: 1, name: 'All is well' })).toBeTruthy();
    const last = await screen.findByRole('region', { name: 'The last 24 hours' });
    expect(within(last).getByText('$2.00')).toBeTruthy();
    // The chart is read by the keyboard; its last place is this hour.
    const chart = within(last).getByRole('slider', { name: 'Calls in each hour' });
    fireEvent.keyDown(chart, { key: 'End' });
    expect(chart.getAttribute('aria-valuetext')).toMatch(/^\d\d:00.*: Calls 7; Refused 0$/);
    expect(within(last).getAllByText('No number a week ago')).toHaveLength(4);
    await accessible();
  });

  test('each thing says its effect and leads on', async () => {
    server.use(
      ...served({
        alerts: [
          alert('huginn.ceiling.reached.grp_1', {
            amount_credits: 40_000_000,
            limit_credits: 40_000_000,
            window: 'day',
          }),
          alert('x.new', {}),
        ],
      }),
      http.get(at('/heimdall/v1/groups'), () =>
        json({ groups: [{ id: 'grp_1', name: 'Support' }] }),
      ),
    );
    await show(log, '/', 'admin');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Two things need attention' }),
    ).toBeTruthy();
    expect(screen.getByText('$40.00 of $40.00 is spent. Calls under it are refused.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the ceilings' }).getAttribute('href')).toBe(
      '/console/ceilings',
    );
    expect(screen.getByRole('heading', { name: 'x.new' })).toBeTruthy();
    expect(
      await screen.findByRole('heading', { name: 'Support has reached its ceiling for today' }),
    ).toBeTruthy();
    await accessible();
  });

  test('the first hour shows the next step, not zeros', async () => {
    server.use(
      ...served({ rows: [] }),
      http.get(at('/huginn/v1/admin/providers'), () => json({ providers: [], next_cursor: null })),
      http.get(at('/huginn/v1/admin/names'), () => json({ names: [], next_cursor: null })),
      http.get(at('/heimdall/v1/keys'), () => json({ keys: [], next_cursor: null })),
    );
    await show(log, '/', 'admin');
    expect(await screen.findByRole('link', { name: 'Add a provider' })).toBeTruthy();
    // The heading comes once the calls were read too, which may be after the step.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Add your first provider' }),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'The last 24 hours' })).toBeNull();
  });

  test('the first hour says who can do a step that the member may not do', async () => {
    server.use(
      ...served({ rows: [] }),
      http.get(at('/huginn/v1/admin/providers'), () => json({ providers: [], next_cursor: null })),
      http.get(at('/huginn/v1/admin/names'), () => json({ names: [], next_cursor: null })),
      http.get(at('/heimdall/v1/keys'), () => json({ keys: [], next_cursor: null })),
    );
    await show(log, '/', 'reader');
    expect(await screen.findByText('This needs the role Admin or higher.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Add a provider' })).toBeNull();
  });

  test('says a change in words, and keeps a subject without words', async () => {
    const event = (id: string, type: string) => ({
      id,
      type,
      product: 'heimdall',
      at: new Date().toISOString(),
      actor: { kind: 'user', id: 'usr_1' },
      data: {},
    });
    server.use(
      http.get(at('/odin/v1/events'), () =>
        json({
          events: [event('1', 'heimdall.key.created'), event('2', 'x.thing.created')],
          next_cursor: null,
        }),
      ),
      http.get(at('/heimdall/v1/users/usr_1'), () =>
        json({ id: 'usr_1', display_name: 'Ines Duarte' }),
      ),
      ...served(),
    );
    await show(log, '/', 'admin');
    const changes = await screen.findByRole('region', { name: 'What changed' });
    expect(await within(changes).findByText('Ines Duarte made a key')).toBeTruthy();
    expect(within(changes).getByText('x.thing.created')).toBeTruthy();
  });

  test('the chart waits for its marks, which stand above it and would push it down', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/odin/v1/events'), async () => {
        await held;
        return failure(500, 'internal');
      }),
      ...served(),
    );
    await show(log, '/', 'admin');
    const last = await screen.findByRole('region', { name: 'The last 24 hours' });
    // Only the chart waits: the figures are there.
    expect(await within(last).findByText('$2.00')).toBeTruthy();
    expect(within(last).queryByRole('slider')).toBeNull();
    expect(within(last).getByRole('status').textContent).toContain('Loading');
    release();
    // It does not need them: when they cannot be read, the chart stands without marks.
    expect(await within(last).findByRole('slider')).toBeTruthy();
  });

  test('an error of usage is said at once, while the events are still read', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/huginn/v1/usage'), () => failure(500, 'internal')),
      http.get(at('/odin/v1/events'), async () => {
        await held;
        return json({ events: [], next_cursor: null });
      }),
      ...served(),
    );
    await show(log, '/', 'admin');
    await screen.findByText('No ceiling has spending yet.');
    const last = screen.getByRole('region', { name: 'The last 24 hours' });
    expect(await within(last).findByText('internal', {}, { timeout: 2000 })).toBeTruthy();
    release();
  });

  test('a time that the clock shows twice in 24 hours is written with its date', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-29T10:20:00Z') });
    vi.stubEnv('TZ', 'Europe/Berlin');
    try {
      expect(zone()).toBe('Europe/Berlin');
      server.use(...served());
      await show(log, '/', 'reader');
      const table = await screen.findByRole('table', { name: 'Calls in each hour' });
      const places = within(table)
        .getAllByRole('rowheader')
        .map((one) => one.textContent);
      expect(places).toHaveLength(24);
      expect(places[0]).toBe('2026-03-28T12:00');
      expect(places[1]).toBe('13:00');
      expect(places.at(-1)).toBe('2026-03-29T12:00');
    } finally {
      vi.unstubAllEnvs();
      vi.useRealTimers();
    }
  });

  test('a part that fails says so, and the others stand', async () => {
    server.use(
      http.get(at('/huginn/v1/usage'), () => failure(500, 'internal')),
      ...served(),
    );
    await show(log, '/', 'admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'All is well' })).toBeTruthy();
    const last = screen.getByRole('region', { name: 'The last 24 hours' });
    expect(await within(last).findByText('internal')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'What changed' })).toBeTruthy();
  });

  test('when nothing can be read it is said once, and can be asked again', async () => {
    let asked = 0;
    const no = () => {
      asked++;
      return failure(503, 'store_unavailable');
    };
    server.use(
      http.get(at('/huginn/v1/usage'), no),
      http.get(at('/huginn/v1/ceilings/state'), no),
      http.get(at('/odin/v1/events'), no),
      http.get(at('/odin/v1/alerts'), no),
      ...served(),
    );
    const { user } = await show(log, '/', 'admin');
    await waitFor(() => expect(screen.getAllByText('store_unavailable')).toHaveLength(1));
    const before = asked;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(asked).toBeGreaterThan(before));
  });

  test('gives the whole number of refused calls, without a note', async () => {
    const hour = hourNames(zone())(Date.now());
    server.use(
      ...served({
        rows: [
          { hour, status: 'ok', calls: 7, refused: 0, credits: 1 },
          { hour, status: 'refused', calls: 2, refused: 243, credits: 0 },
        ],
      }),
    );
    await show(log, '/', 'reader');
    const last = await screen.findByRole('region', { name: 'The last 24 hours' });
    expect((await within(last).findAllByText('243')).length).toBeGreaterThan(0);
    expect(last.textContent).not.toContain('are not counted');
  });

  test('each thing has a state in words and one button, and only the first is the main one', async () => {
    server.use(
      ...served({
        alerts: [
          alert('huginn.ceiling.reached.grp_1', {
            amount_credits: 40_000_000,
            limit_credits: 40_000_000,
            window: 'day',
          }),
          alert('huginn.route.unhealthy.rte_1', { model: 'mdl_1', provider: 'prv_1' }),
        ],
      }),
    );
    await show(log, '/', 'admin');
    const list = within(await screen.findByRole('list', { name: 'Attention' }));
    const [first, second] = list.getAllByRole('listitem');
    expect(within(first!).getByText('Refused')).toBeTruthy();
    expect(within(second!).getByText('Second route')).toBeTruthy();
    expect(within(first!).getAllByRole('link')).toHaveLength(1);
    expect(within(second!).getAllByRole('link')).toHaveLength(1);
    const main = screen.getByRole('main').querySelectorAll('.bg-primary');
    expect(main).toHaveLength(1);
    expect(first!.contains(main[0]!)).toBe(true);
  });

  test('the date and the time stand under the sentence, and all alerts are one press away', async () => {
    server.use(...served());
    await show(log, '/', 'reader');
    const title = await screen.findByRole('heading', { level: 1, name: 'All is well' });
    const day = new Intl.DateTimeFormat(navigator.language, { weekday: 'long' }).format(new Date());
    expect(title.parentElement!.textContent).toContain(day);
    expect(screen.getByRole('link', { name: 'All alerts' }).getAttribute('href')).toBe(
      '/console/alerts',
    );
  });

  test('the length of time is chosen at the right, and stays in the address', async () => {
    const hour = (back: number) => hourNames(zone())(Date.now() - back * 3_600_000);
    server.use(
      ...served({
        rows: [
          { hour: hour(1), status: 'ok', calls: 7, credits: 0 },
          { hour: hour(9), status: 'ok', calls: 20, credits: 0 },
        ],
      }),
    );
    const { user } = await show(log, '/', 'reader');
    const day = await screen.findByRole('region', { name: 'The last 24 hours' });
    expect(await within(day).findByText('27')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Last 24 hours' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Last 6 hours' }));
    const part = await screen.findByRole('region', { name: 'The last 6 hours' });
    expect(within(part).getAllByText('7').length).toBeGreaterThan(0);
    expect(window.location.search).toBe('?hours=6');
    expect(within(part).getAllByRole('rowheader')).toHaveLength(6);
  });

  test('what changed has the number that the chart gives it', async () => {
    server.use(
      http.get(at('/odin/v1/events'), () =>
        json({
          events: [
            {
              id: '1',
              type: 'x.thing.created',
              product: 'heimdall',
              at: new Date().toISOString(),
              actor: { kind: 'user', id: '' },
              data: {},
            },
          ],
          next_cursor: null,
        }),
      ),
      ...served(),
    );
    await show(log, '/', 'admin');
    const last = await screen.findByRole('region', { name: 'The last 24 hours' });
    await within(last).findByRole('slider');
    expect(last.querySelector('[data-mark]')!.textContent).toBe('1');
    expect(within(last).queryByText('x.thing.created')).toBeNull();
    const changes = screen.getByRole('region', { name: 'What changed' });
    expect(within(changes).getByText('Number 1 in the chart')).toBeTruthy();
  });
});
