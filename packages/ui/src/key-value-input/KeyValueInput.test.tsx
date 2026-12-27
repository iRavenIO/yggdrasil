// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { KeyValueInput } from './KeyValueInput';

it('adds, refuses a duplicate and removes, all by the keyboard', async () => {
  const change = vi.fn();
  render(<KeyValueInput label="Attributes" onValueChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  const key = screen.getByRole<HTMLInputElement>('textbox', { name: 'Key' });
  expect(document.activeElement).toBe(key);
  await user.keyboard('team');
  await user.tab();
  await user.keyboard('research{Enter}');
  expect(change).toHaveBeenLastCalledWith([{ key: 'team', value: 'research' }]);
  expect(document.activeElement).toBe(key);

  await user.keyboard('team{Enter}');
  expect(change).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert').textContent).toBe('team is already there');

  await user.clear(key);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove team' }));
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith([]);
  expect(document.activeElement).toBe(key);
});
