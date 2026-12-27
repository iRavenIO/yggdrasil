// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { IconButton } from './IconButton';

it('has a name and is pressed by the keyboard', async () => {
  const press = vi.fn();
  render(<IconButton label="Delete" icon={<svg aria-hidden />} onClick={press} />);
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete' }));
  await user.keyboard('{Enter} ');
  expect(press).toHaveBeenCalledTimes(2);
});
