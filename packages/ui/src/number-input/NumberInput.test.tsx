// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { NumberInput } from './NumberInput';

it('gives a number, or null when empty', async () => {
  const change = vi.fn();
  render(<NumberInput aria-label="Retries" onValueChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('42');
  expect(change).toHaveBeenLastCalledWith(42);
  await user.keyboard('{Backspace}{Backspace}');
  expect(change).toHaveBeenLastCalledWith(null);
  expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Retries' }).value).toBe('');
});
