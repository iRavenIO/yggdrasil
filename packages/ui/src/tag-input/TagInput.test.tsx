// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TagInput } from './TagInput';

it('adds, refuses a duplicate and removes, all by the keyboard', async () => {
  const change = vi.fn();
  render(<TagInput aria-label="Tags" onValueChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Tags' });
  await user.keyboard('one{Enter} two ,');
  expect(change).toHaveBeenLastCalledWith(['one', 'two']);

  await user.keyboard('one{Enter}');
  expect(change).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('alert').textContent).toBe('one is already there');

  await user.clear(input);
  await user.keyboard('{Backspace}');
  expect(change).toHaveBeenLastCalledWith(['one']);

  await user.tab({ shift: true });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove one' }));
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith([]);
  expect(document.activeElement).toBe(input);
});
