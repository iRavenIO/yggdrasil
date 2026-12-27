// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { NavMenu } from './NavMenu';

it('opens over the page with the focus inside, and gives it back', async () => {
  render(
    <NavMenu>
      <a href="#x" aria-current="page">
        X
      </a>
    </NavMenu>,
  );
  const user = userEvent.setup();
  const button = screen.getByRole('button', { name: 'Pages' });
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('link')).toBeNull();

  await user.click(button);
  const dialog = screen.getByRole('dialog', { name: 'Pages' });
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(dialog.contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(button));
  expect(screen.queryByRole('dialog')).toBeNull();

  await user.click(button);
  await user.click(screen.getByRole('link', { name: 'X' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
