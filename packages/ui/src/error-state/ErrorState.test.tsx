// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ErrorState } from './ErrorState';
const error = { code: 'unavailable', message: 'Saga is not reachable.', requestId: 'req_01J9Z4' };

it('shows the code and the request id, and copies the id by the keyboard', async () => {
  const retry = vi.fn();
  render(<ErrorState error={error} onRetry={retry} />);
  const alert = screen.getByRole('alert');
  for (const text of Object.values(error)) expect(alert.textContent).toContain(text);
  // After setup(): user-event puts its own clipboard in place.
  const user = userEvent.setup();
  const write = vi.spyOn(navigator.clipboard, 'writeText');
  await user.tab();
  await user.keyboard('{Enter}');
  expect(retry).toHaveBeenCalledTimes(1);
  await user.tab();
  await user.keyboard('{Enter}');
  expect(write).toHaveBeenCalledWith('req_01J9Z4');
  expect(screen.getByRole('status').textContent).toBe('Copied');
});

it('says so when the clipboard is refused', async () => {
  render(<ErrorState error={error} />);
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refused'));
  await user.click(screen.getByRole('button', { name: 'Copy request id' }));
  expect(screen.getByRole('status').textContent).toContain('Could not copy');
});
