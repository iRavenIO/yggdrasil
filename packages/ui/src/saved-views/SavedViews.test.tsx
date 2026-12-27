// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { SavedViews } from './SavedViews';

const views = [
  { id: 'viw_1', name: 'Errors', filter: 'status=error', shared: false, owner: 'me' },
  { id: 'viw_2', name: 'Costly', filter: 'cost.min=1', shared: true, owner: 'other' },
];
const setup = (more: Partial<Parameters<typeof SavedViews>[0]> = {}) => {
  const calls = { onOpen: vi.fn(), onSave: vi.fn(), onDelete: vi.fn() };
  render(<SavedViews views={views} me="me" {...calls} {...more} />);
  return { ...calls, user: userEvent.setup() };
};
const violations = async () =>
  (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations.map(
    (v) => v.id,
  );
async function open(user: ReturnType<typeof userEvent.setup>) {
  screen.getByRole('button', { name: 'Saved views' }).focus();
  await user.keyboard('{Enter}');
  await screen.findByRole('dialog');
}

describe('SavedViews', () => {
  it('opens a view by the keyboard and closes', async () => {
    const { user, onOpen } = setup();
    await open(user);
    expect(await violations()).toEqual([]);
    screen.getByRole('button', { name: 'Costly' }).focus();
    await user.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledWith(views[1]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('saves a name, shared or not, and never an empty one', async () => {
    const { user, onSave } = setup();
    await open(user);
    const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of this view' });
    name.focus();
    await user.keyboard('   {Enter}');
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(name);
    await user.keyboard('Mine');
    screen.getByRole('checkbox').focus();
    await user.keyboard(' ');
    name.focus();
    await user.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledWith({ name: 'Mine', shared: true });
    await waitFor(() => expect(name.value).toBe(''));
  });

  it('keeps the name when saving fails', async () => {
    const { user } = setup({ onSave: () => Promise.reject(new Error('no')) });
    await open(user);
    const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of this view' });
    name.focus();
    await user.keyboard('Mine{Enter}');
    expect(name.value).toBe('Mine');
  });

  it('lets only the owner delete, and asks for the name first', async () => {
    const { user, onDelete } = setup();
    await open(user);
    expect(screen.queryByRole('button', { name: 'Delete Costly' })).toBeNull();
    screen.getByRole('button', { name: 'Delete Errors' }).focus();
    await user.keyboard('{Enter}');
    const field = await screen.findByRole('textbox', { name: 'Type Errors to confirm' });
    expect(onDelete).not.toHaveBeenCalled();
    expect(await violations()).toEqual([]);
    field.focus();
    await user.keyboard('Errors{Enter}');
    expect(onDelete).toHaveBeenCalledWith(views[0]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
