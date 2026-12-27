// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Checkbox } from './Checkbox';

it('is ticked and cleared by Space', async () => {
  const change = vi.fn();
  render(<Checkbox label="Send a mail" onCheckedChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Send a mail' }));
  await user.keyboard('  ');
  expect(change.mock.calls).toEqual([[true], [false]]);
});

it('says what is wrong under the box', () => {
  render(<Checkbox label="I have the key" error="Tick this to go on." />);
  const box = screen.getByRole('checkbox', { name: 'I have the key' });
  expect(box.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(box.getAttribute('aria-describedby')!)?.textContent).toBe(
    'Tick this to go on.',
  );
});
