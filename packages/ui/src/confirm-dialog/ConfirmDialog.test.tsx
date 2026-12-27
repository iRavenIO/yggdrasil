// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
const props = { title: 'Delete the group', description: 'All is lost.', name: 'research' };
const action = () => screen.getByRole('button', { name: /Delete/ }) as HTMLButtonElement;

it('keeps the action off until the exact name is typed', async () => {
  const confirm = vi.fn();
  render(<ConfirmDialog {...props} defaultOpen onConfirm={confirm} />);
  const user = userEvent.setup();
  const input = screen.getByLabelText('Type research to confirm');
  for (const wrong of ['researc', 'Research', 'research ']) {
    await user.clear(input);
    await user.type(input, wrong);
    expect(action().disabled).toBe(true);
    await user.keyboard('{Enter}');
  }
  expect(confirm).not.toHaveBeenCalled();
  await user.clear(input);
  await user.type(input, 'research');
  expect(action().disabled).toBe(false);
});

it('presses once only, stays open while it works and closes on success', async () => {
  let done = () => {};
  const confirm = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
  render(<ConfirmDialog {...props} defaultOpen onConfirm={confirm} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Type research to confirm'), 'research{Enter}{Enter}');
  await user.click(action());
  await user.dblClick(action());
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeDefined();
  expect(confirm).toHaveBeenCalledTimes(1);
  await act(async () => done());
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('presses once when two presses come in the same turn', () => {
  const confirm = vi.fn(() => new Promise<void>(() => {}));
  render(<ConfirmDialog {...props} defaultOpen onConfirm={confirm} />);
  fireEvent.change(screen.getByLabelText('Type research to confirm'), {
    target: { value: 'research' },
  });
  const form = document.querySelector('form')!;
  act(() => {
    fireEvent.submit(form);
    fireEvent.submit(form);
  });
  expect(confirm).toHaveBeenCalledTimes(1);
});

it('stays open after a failure and can be tried again', async () => {
  const confirm = vi.fn(() => Promise.reject(new Error('no')));
  render(<ConfirmDialog {...props} defaultOpen onConfirm={confirm} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Type research to confirm'), 'research{Enter}');
  await user.click(action());
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('dialog')).toBeDefined();
});
