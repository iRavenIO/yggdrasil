// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from '../button/Button';
import { Menu } from './Menu';

const focused = () => document.activeElement?.textContent;

it('opens, moves by arrows, chooses, closes by Escape and gives the focus back', async () => {
  const chosen = vi.fn();
  render(
    <Menu
      trigger={<Button>Actions</Button>}
      items={[
        { id: 'a', label: 'Rename' },
        { id: 'b', label: 'Copy', disabled: true },
        { id: 'c', label: 'Delete', onSelect: chosen },
      ]}
    />,
  );
  const user = userEvent.setup();
  await user.tab();
  const trigger = document.activeElement;
  await user.keyboard('{Enter}');
  await waitFor(() => expect(focused()).toBe('Rename'));
  await user.keyboard('{ArrowDown}');
  await waitFor(() => expect(focused()).toBe('Delete'));
  await user.keyboard('{ArrowUp}');
  await waitFor(() => expect(focused()).toBe('Rename'));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));

  await user.keyboard('{ArrowDown}');
  await waitFor(() => expect(focused()).toBe('Rename'));
  await user.keyboard('{ArrowDown}');
  await waitFor(() => expect(focused()).toBe('Delete'));
  await user.keyboard('{Enter}');
  expect(chosen).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it('offers one of several values, says which is chosen, and tells of another by keyboard', async () => {
  const chosen = vi.fn();
  render(
    <Menu
      trigger={<Button>Me</Button>}
      items={[
        {
          id: 'theme',
          label: 'Theme',
          value: 'system',
          options: [
            { value: 'system', label: 'System' },
            { value: 'dark', label: 'Dark' },
          ],
          onValueChange: chosen,
        },
        { id: 'out', label: 'Sign out' },
      ]}
    />,
  );
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}');
  const group = await screen.findByRole('group', { name: 'Theme' });
  expect(group.querySelectorAll('[role="menuitemradio"]')).toHaveLength(2);
  expect(screen.getByRole('menuitemradio', { name: 'System', checked: true })).toBeTruthy();
  expect(screen.getByRole('menuitemradio', { name: 'Dark', checked: false })).toBeTruthy();
  await waitFor(() => expect(focused()).toBe('System'));
  await user.keyboard('{ArrowDown}{Enter}');
  expect(chosen).toHaveBeenCalledWith('dark');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
});
