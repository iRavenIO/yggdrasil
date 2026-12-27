// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';
it('is a named dialog that its close button closes', async () => {
  const change = vi.fn();
  render(<Drawer defaultOpen title="Call" onOpenChange={change} labels={{ close: 'Zu' }} />);
  expect(screen.getByRole('dialog', { name: 'Call' })).toBeDefined();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Zu' }));
  expect(change).toHaveBeenCalledWith(false);
  expect(screen.queryByRole('dialog')).toBeNull();
});
