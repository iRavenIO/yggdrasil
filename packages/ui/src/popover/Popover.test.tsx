// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Button } from '../button/Button';
import { Popover } from './Popover';
it('opens by the keyboard, closes by Escape and gives the focus back', async () => {
  render(
    <Popover trigger={<Button>Details</Button>} label="Details of the call">
      <Button>Inside</Button>
    </Popover>,
  );
  const user = userEvent.setup();
  await user.tab();
  const trigger = document.activeElement;
  await user.keyboard('{Enter}');
  expect(screen.getByRole('dialog', { name: 'Details of the call' })).toBeDefined();
  expect(document.activeElement?.textContent).toBe('Inside');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it('is a sheet with its name as title on a phone, where that is asked for', async () => {
  const phone = document.documentElement.style;
  phone.setProperty('--phone', '1');
  render(
    <Popover sheet trigger={<Button>Filters</Button>} label="Filters">
      <Button>Inside</Button>
    </Popover>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  const sheet = screen.getByRole('dialog', { name: 'Filters' });
  expect(sheet.contains(screen.getByRole('heading', { name: 'Filters' }))).toBe(true);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  phone.removeProperty('--phone');
});
