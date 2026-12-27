// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Radio } from './Radio';

it('is one stop for Tab, and the arrows move the choice', async () => {
  const change = vi.fn();
  render(
    <Radio
      aria-label="Who"
      defaultValue="a"
      onValueChange={change}
      options={[
        { value: 'a', label: 'All' },
        { value: 'b', label: 'Some' },
      ]}
    />,
  );
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'All' }));
  // Radix chooses on focus only while the arrow key is held down.
  await user.keyboard('{ArrowDown>}');
  await waitFor(() => expect(change).toHaveBeenCalledWith('b'));
  await user.keyboard('{/ArrowDown}');
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Some' }));
});
