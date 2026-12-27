// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { MultiSelect } from './MultiSelect';

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo' },
  { value: 'c', label: 'Charlie' },
];

it('chooses several, stays open, and removes by the keyboard', async () => {
  const change = vi.fn();
  render(<MultiSelect aria-label="Models" options={options} onValueChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  // What the button shows is a part of its name.
  const trigger = screen.getByRole('button', { name: 'Models Choose' });
  await user.keyboard('{Enter}');
  await user.keyboard('{Enter}{End}{Enter}');
  expect(change).toHaveBeenLastCalledWith(['a', 'c']);
  await user.keyboard('{Home}{ArrowDown}{Enter}');
  expect(change).toHaveBeenLastCalledWith(['a', 'c', 'b']);
  await user.keyboard('zzz');
  expect(screen.getByRole('status').textContent).toBe('Nothing found');
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(trigger);
  expect(trigger.textContent).toBe('3 chosen');

  await user.tab({ shift: true });
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Alpha' }));
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith(['c', 'b']);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Charlie' }));
  await user.keyboard('{Enter}{Enter}');
  expect(change).toHaveBeenLastCalledWith([]);
  expect(document.activeElement).toBe(trigger);
});
