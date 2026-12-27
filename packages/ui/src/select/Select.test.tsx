// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { Select } from './Select';

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo' },
  { value: 'c', label: 'Charlie' },
];
const focused = () => document.activeElement?.textContent;

it('opens, moves, finds by typing, chooses and closes by the keyboard', async () => {
  const change = vi.fn();
  render(
    <Field label="Model">
      <Select options={options} onValueChange={change} />
    </Field>,
  );
  const user = userEvent.setup();
  await user.tab();
  const trigger = screen.getByRole('combobox', { name: 'Model' });
  expect(document.activeElement).toBe(trigger);

  await user.keyboard('{Enter}');
  await vi.waitFor(() => expect(focused()).toBe('Alpha'));
  await user.keyboard('{ArrowDown}');
  await vi.waitFor(() => expect(focused()).toBe('Bravo'));
  await user.keyboard('{End}');
  await vi.waitFor(() => expect(focused()).toBe('Charlie'));
  await user.keyboard('{Home}');
  await vi.waitFor(() => expect(focused()).toBe('Alpha'));
  await user.keyboard('ch');
  await vi.waitFor(() => expect(focused()).toBe('Charlie'));
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('c');
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger));

  await user.keyboard('{Enter}');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('listbox')).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(change).toHaveBeenCalledTimes(1);
});

it('says that there is nothing', () => {
  render(<Select aria-label="Model" options={[]} defaultOpen />);
  expect(screen.getByRole('option').textContent).toBe('Nothing to choose');
});

it('looks as a filter when it is one', () => {
  render(<Select aria-label="Role" options={[{ value: 'a', label: 'Any' }]} chip={{ on: true }} />);
  const look = screen.getByRole('combobox', { name: 'Role' }).className;
  expect(look).toContain('rounded-full');
  expect(look).toContain('bg-chosen');
});
