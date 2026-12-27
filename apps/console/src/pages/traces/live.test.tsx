// @vitest-environment jsdom
// The live page against a fake stream.
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, show } from '../../test/render';
import { KEPT, reduce } from './Live';

const { server, log } = heimdall();
let requests: Request[] = [];
let stream: ReadableStreamDefaultController<Uint8Array>;
let cancelled = 0;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  server.use(...around(), live());
  requests = [];
  cancelled = 0;
});
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});
afterAll(() => server.close());

const live = () =>
  http.get(at('/saga/v1/live'), ({ request }) => {
    requests.push(request);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller;
        controller.enqueue(new TextEncoder().encode(': open\n\n'));
      },
      cancel() {
        cancelled += 1;
      },
    });
    return new HttpResponse(body, { headers: { 'Content-Type': 'text/event-stream' } });
  });

const event = (n: number) =>
  `event: span\ndata: ${JSON.stringify({ trace: `tr${n}`, span: 's', name: `call ${n}` })}\n\n`;
const push = async (text: string) => {
  await act(async () => {
    stream.enqueue(new TextEncoder().encode(text));
    await new Promise((resolve) => setTimeout(resolve));
  });
};
const names = () => screen.queryAllByRole('link', { name: /^call / }).map((one) => one.textContent);

async function open(path = '/live', role = 'admin') {
  const shown = await show(log, path, role);
  await screen.findByText('Connected.');
  return shown;
}

describe('the live list', () => {
  test('shows spans newest first, asked with the token in a header only', async () => {
    await open('/live?status=ok&from=2026-01-01T00:00:00Z&score.a.above=1');
    const request = requests[0]!;
    expect(new URL(request.url).search).toBe('?status=ok');
    expect(request.headers.get('authorization')).toMatch(/^Bearer /);
    expect(request.url).not.toContain(log.issued.at(-1)!);
    expect(screen.getByRole('alert').textContent).toContain('score.a.above');
    await push(event(1) + event(2));
    await waitFor(() => expect(names()).toEqual(['call 2', 'call 1']));
    // Rows are not announced one by one.
    expect(
      screen.getByRole('list', { name: 'Newest spans' }).closest('[aria-live], [role="log"]'),
    ).toBeNull();
    await accessible();
  });

  test('keeps the newest 500 and shows what the service skipped', async () => {
    await open();
    await push(Array.from({ length: 600 }, (_, i) => event(i + 1)).join(''));
    await push('event: skipped\ndata: {"count":7}\n\nevent: skipped\ndata: {"count":5}\n\n');
    expect(screen.getByText(`Shown: ${KEPT}`)).toBeTruthy();
    expect(screen.getByText(/too many came: 12/)).toBeTruthy();
    expect(names()[0]).toBe('call 600');
    expect(names().length).toBeLessThan(100);
  });

  test('pause holds the rows and go on brings in what waited', async () => {
    const { user } = await open();
    await push(event(1));
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    // The pointer has left the button and is not in the list.
    await push(event(2));
    expect(names()).toEqual(['call 1']);
    expect(screen.getByText('New, waiting to be shown: 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Go on' }));
    expect(names()).toEqual(['call 2', 'call 1']);
  });

  test('rows do not move while the focus or the scroll is in the list', async () => {
    await open();
    await push(event(1) + event(2));
    const row = screen.getByRole('link', { name: 'call 1' });
    act(() => row.focus());
    await push(event(3));
    expect(names()).toEqual(['call 2', 'call 1']);
    expect(document.activeElement).toBe(row);
    act(() => row.blur());
    expect(names()).toEqual(['call 3', 'call 2', 'call 1']);
    const scroller = screen.getByRole('list', { name: 'Newest spans' }).parentElement!;
    // jsdom lays nothing out, so the position is given.
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, writable: true, value: 10 });
    fireEvent.scroll(scroller);
    await push(event(4));
    expect(names()[0]).toBe('call 3');
    scroller.scrollTop = 0;
    fireEvent.scroll(scroller);
    expect(names()[0]).toBe('call 4');
  });

  test('leaving the page ends the stream', async () => {
    const view = await open();
    view.unmount();
    await waitFor(() => expect(cancelled).toBe(1));
    expect(requests).toHaveLength(1);
  });

  test('says that the right to read is gone, and does not try again', async () => {
    server.use(http.get(at('/saga/v1/live'), () => failure(403, 'forbidden')));
    await show(log, '/live', 'admin');
    expect(await screen.findByText(/you may not read traces any more/)).toBeTruthy();
    await accessible();
  });

  test('a 401 after a new token stops the stream and keeps the sign-in', async () => {
    let tries = 0;
    server.use(
      http.get(at('/saga/v1/live'), () => {
        tries += 1;
        return failure(401, 'invalid_token');
      }),
    );
    const before = log.renewals.length;
    const { went } = await show(log, '/live', 'admin');
    expect(await screen.findByText(/you may not read traces any more/)).toBeTruthy();
    expect(tries).toBe(2);
    // The one at the start of the tab, and the one after the refusal.
    expect(log.renewals.length - before).toBe(2);
    expect(went).toEqual([]);
  });
});

test('a list that is held does not grow without end', () => {
  let rows: Parameters<typeof reduce>[0] = { shown: [], waiting: [], held: true, skipped: 0 };
  const span = {
    trace: 't',
    span: 's',
    kind: '',
    name: '',
    user: '',
    model: '',
    at: '',
    ms: 0,
    status: '',
    credits: 0,
  };
  for (let n = 0; n < KEPT + 100; n += 1) {
    rows = reduce(rows, { type: 'span', span: { ...span, span: `s${n}` } });
  }
  expect(rows.waiting).toHaveLength(KEPT);
  expect(reduce(rows, { type: 'hold', held: false }).shown).toHaveLength(KEPT);
});

describe('a span that comes again', () => {
  const twice = (name: string) =>
    `event: span\ndata: ${JSON.stringify({ trace: 'tr1', span: 's', name })}\n\n`;

  test('gives one row, the later one, also when it comes while the list is held', async () => {
    const { user } = await open();
    await push(twice('call first') + event(2) + twice('call second'));
    expect(names()).toEqual(['call second', 'call 2']);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    await push(twice('call third') + twice('call fourth'));
    expect(screen.getByText('New, waiting to be shown: 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Go on' }));
    expect(names()).toEqual(['call fourth', 'call 2']);
  });

  test('its time and its cost are isolated', async () => {
    await open();
    await push(event(1));
    for (const text of ['0 ms', '$0']) {
      expect(screen.getByText((words) => words.startsWith(text)).closest('bdi')).not.toBeNull();
    }
  });
});
