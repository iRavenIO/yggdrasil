// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Button } from '../button/Button';
import { Tooltip } from './Tooltip';
it('shows on focus and goes by Escape', async () => {
  render(
    <Tooltip content="Shown in UTC">
      <Button>Time</Button>
    </Tooltip>,
  );
  const user = userEvent.setup();
  await user.tab();
  expect((await screen.findByRole('tooltip')).textContent).toBe('Shown in UTC');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).toBeNull();
});
