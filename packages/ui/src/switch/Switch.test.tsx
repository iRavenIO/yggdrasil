// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Switch } from './Switch';

it('is turned on by Space and off by Enter', async () => {
  const change = vi.fn();
  render(<Switch label="Capture calls" onCheckedChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('switch', { name: 'Capture calls' }));
  await user.keyboard(' {Enter}');
  expect(change.mock.calls).toEqual([[true], [false]]);
});

it('says its state in a word, which changes with it', async () => {
  render(<Switch label="Passkeys" labels={{ on: 'Yes', off: 'No' }} />);
  screen.getByText('No');
  await userEvent.click(screen.getByRole('switch', { name: 'Passkeys' }));
  screen.getByText('Yes');
  expect(screen.queryByText('No')).toBeNull();
});

it('keeps its name where the label is not seen', () => {
  render(<Switch label="Passkeys" labelHidden />);
  screen.getByRole('switch', { name: 'Passkeys' });
  expect(screen.getByText('Passkeys').className).toBe('sr-only');
});
