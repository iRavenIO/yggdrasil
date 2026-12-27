// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { MediaView } from './MediaView';
import { readReference } from './reference';

const sha = 'c'.repeat(64);
const ref = (type: string) => `odin-media://${sha}/${type}`;
let asked = 0;
const ticket = vi.fn(() => Promise.resolve({ url: `/file?t=${++asked}` }));
let seen: ((inView?: boolean) => void)[] = [];

beforeEach(() => {
  asked = 0;
  seen = [];
  ticket.mockClear();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly tell: (entries: object[]) => void) {}
      observe() {
        seen.push((inView = true) => this.tell([{ isIntersecting: inView }]));
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('only a kept type with a whole hash is a reference', () => {
  expect(readReference(ref('image/png'))?.kind).toBe('image');
  for (const bad of ['text/html', 'image/svg+xml', 'toString', '__proto__']) {
    expect(readReference(ref(bad))).toBeUndefined();
  }
  expect(readReference('odin-media://../../x/image/png')).toBeUndefined();
  expect(readReference('https://example.com/a.png')).toBeUndefined();
});

test('a picture is asked for only when it is in view, and a failure is told', async () => {
  render(<MediaView reference={ref('image/png')} ticket={ticket} />);
  expect(ticket).not.toHaveBeenCalled();
  seen.forEach((see) => see(false));
  expect(ticket).not.toHaveBeenCalled();
  seen.forEach((see) => see());
  const image = await screen.findByRole('img');
  expect(image.getAttribute('src')).toBe('/file?t=1');
  // The ticket may have ended: one new one, and then it is given up.
  fireEvent.error(image);
  await waitFor(() => expect(screen.getByRole('img').getAttribute('src')).toBe('/file?t=2'));
  fireEvent.error(screen.getByRole('img'));
  expect(await screen.findByText('This file cannot be had.')).toBeTruthy();
  expect(ticket).toHaveBeenCalledTimes(2);
});

test('a refused ticket says that the file cannot be had', async () => {
  render(
    <MediaView reference={ref('audio/ogg')} ticket={() => Promise.reject(new Error('404'))} />,
  );
  await userEvent.click(screen.getByRole('button'));
  expect(await screen.findByText('This file cannot be had.')).toBeTruthy();
});

test('a film asks when played, and a ticket that ended is renewed where it stood', async () => {
  render(<MediaView reference={ref('video/mp4')} ticket={ticket} />);
  seen.forEach((see) => see());
  expect(ticket).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: /Play/ }));
  const film = await waitFor(() => document.querySelector('video')!);
  expect(film.getAttribute('src')).toBe('/file?t=1');
  fireEvent.loadedData(film);
  fireEvent.play(film);
  for (const [at, next] of [
    [42, 2],
    [77, 3],
  ] as const) {
    film.currentTime = at;
    fireEvent.error(film);
    await waitFor(() => expect(film.getAttribute('src')).toBe(`/file?t=${next}`));
    film.currentTime = 0;
    vi.mocked(film.play).mockClear();
    fireEvent.loadedData(film);
    expect(film.currentTime).toBe(at);
    expect(film.play).toHaveBeenCalled();
  }
});

test('a PDF is saved and its ticket never stands in the address bar', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response('pdf'))),
  );
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  const clicked: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this.href);
  });
  const open = vi.spyOn(window, 'open');
  render(<MediaView reference={ref('application/pdf')} ticket={ticket} />);
  expect(document.querySelector('a')).toBeNull();
  await userEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(clicked).toEqual(['blob:x']));
  expect(open).not.toHaveBeenCalled();
  expect(window.location.href).not.toContain('t=1');
});

test('an address that stays the same is loaded once more, and then the failure is said', async () => {
  const same = () => Promise.resolve({ url: '/file' });
  render(<MediaView reference={ref('image/png')} ticket={same} />);
  act(() => seen[0]!());
  const first = await screen.findByRole('img');
  fireEvent.error(first);
  await waitFor(() => expect(screen.getByRole('img')).not.toBe(first));
  fireEvent.error(screen.getByRole('img'));
  expect((await screen.findByRole('status')).textContent).toBe('This file cannot be had.');
});
