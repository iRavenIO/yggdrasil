// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Dialog } from '../dialog/Dialog';
import { CommandMenu } from './CommandMenu';

afterEach(() => vi.restoreAllMocks());

it('opens by Ctrl K, finds by id, chooses by arrows and closes by Escape', async () => {
  const users = vi.fn();
  const keys = vi.fn();
  const groups = [
    {
      heading: 'Pages',
      items: [
        { id: 'p1', label: 'Users', onSelect: users },
        { id: 'p2', label: 'Keys', keywords: ['key_7f3'], onSelect: keys },
      ],
    },
  ];
  render(
    <>
      <button type="button">Before</button>
      <CommandMenu groups={groups} />
    </>,
  );
  const user = userEvent.setup();
  await user.tab();
  const before = document.activeElement;
  await user.keyboard('{Control>}k{/Control}');
  const input = screen.getByRole('combobox', { name: 'Command menu' });
  expect(document.activeElement).toBe(input);
  await user.keyboard('{ArrowDown}{ArrowUp}{End}{Enter}');
  expect(keys).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(before));

  await user.keyboard('{Control>}k{/Control}7f3');
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Keys']);
  await user.keyboard('zz');
  expect(screen.getByRole('status').textContent).toBe('Nothing found');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(before));
  expect(users).not.toHaveBeenCalled();
});

const one = [{ heading: 'Pages', items: [{ id: 'p1', label: 'Users', onSelect: () => {} }] }];
const shown = () => screen.queryByRole('combobox') !== null;

it('opens on a Mac by Cmd K only: Ctrl K deletes to the end of the line there', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel)');
  render(<CommandMenu groups={one} />);
  const user = userEvent.setup();
  await user.keyboard('{Control>}k{/Control}');
  expect(shown()).toBe(false);
  await user.keyboard('{Meta>}k{/Meta}');
  expect(shown()).toBe(true);
});

it.each([
  ['the key of the system', { metaKey: true }],
  ['Shift too, which belongs to the browser', { ctrlKey: true, shiftKey: true }],
  ['Alt too, which types a letter on some keyboards', { ctrlKey: true, altKey: true }],
  ['a key that is held', { ctrlKey: true, repeat: true }],
])('leaves alone %s', (_, how) => {
  render(<CommandMenu groups={one} />);
  const event = new KeyboardEvent('keydown', { key: 'k', cancelable: true, bubbles: true, ...how });
  act(() => void window.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(false);
  expect(shown()).toBe(false);
});

it('does not open over a dialog', async () => {
  render(
    <>
      <Dialog open title="A key" dismissible={false}>
        <button type="button">Copy</button>
      </Dialog>
      <CommandMenu groups={one} />
    </>,
  );
  await userEvent.setup().keyboard('{Control>}k{/Control}');
  expect(shown()).toBe(false);
});

it('says beside a name what it is, both as text of their own direction', async () => {
  const items = [{ id: 'a', label: '<b>x</b>', detail: 'Model', onSelect: () => {} }];
  render(<CommandMenu defaultOpen groups={[{ heading: 'Things', items }]} />);
  const option = screen.getByRole('option');
  expect([...option.querySelectorAll('bdi')].map((one) => one.textContent)).toEqual([
    '<b>x</b>',
    'Model',
  ]);
  expect(option.querySelector('b')).toBeNull();
  // What it is does not find it.
  await userEvent.setup().type(screen.getByRole('combobox'), 'model');
  expect(screen.queryByRole('option')).toBeNull();
});
