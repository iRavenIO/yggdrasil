// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Banner } from './Banner';
it('tells a danger at once, the rest politely, and is dismissed by the keyboard', async () => {
  const dismiss = vi.fn();
  render(
    <>
      <Banner tone="danger" onDismiss={dismiss}>
        Broken
      </Banner>
      <Banner>Fine</Banner>
    </>,
  );
  expect(screen.getByRole('alert').textContent).toContain('Error: Broken');
  expect(screen.getByRole('status').textContent).toContain('Information: Fine');
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}');
  expect(dismiss).toHaveBeenCalledTimes(1);
});
