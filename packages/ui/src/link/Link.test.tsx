// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Link } from './Link';

it('is reached and followed by the keyboard', async () => {
  const follow = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
  render(
    <Link href="#users" onClick={follow}>
      Users
    </Link>,
  );
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Users' }));
  await user.keyboard('{Enter}');
  expect(follow).toHaveBeenCalledTimes(1);
});

it('goes nowhere when disabled', () => {
  render(
    <Link href="#users" disabled>
      Users
    </Link>,
  );
  expect(screen.getByRole('link').hasAttribute('href')).toBe(false);
});
