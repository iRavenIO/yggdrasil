// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { Combobox } from './Combobox';

const options = [
  { value: 'id-1', label: 'Alpha' },
  { value: 'id-2', label: 'Bravo' },
  { value: 'id-3', label: 'Charlie' },
];
const active = () =>
  screen.queryAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')
    ?.textContent;

it('opens, moves, finds, chooses and closes by the keyboard', async () => {
  const change = vi.fn();
  render(
    <Field label="Model">
      <Combobox options={options} onValueChange={change} />
    </Field>,
  );
  const user = userEvent.setup();
  await user.tab();
  const trigger = screen.getByRole('button', { name: 'Model Choose' });
  await user.keyboard('{Enter}');
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
  expect(active()).toBe('Alpha');
  await user.keyboard('{ArrowDown}');
  expect(active()).toBe('Bravo');
  await user.keyboard('{End}');
  expect(active()).toBe('Charlie');
  await user.keyboard('{Home}');
  expect(active()).toBe('Alpha');

  // The value is not searched, only the label.
  await user.keyboard('id-');
  expect(screen.getByRole('status').textContent).toBe('Nothing found');
  await user.keyboard('{Backspace}{Backspace}{Backspace}rav{Enter}');
  expect(change).toHaveBeenCalledWith('id-2');
  expect(document.activeElement).toBe(trigger);
  expect(trigger.textContent).toBe('Bravo');

  await user.keyboard('{Enter}{Escape}');
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(change).toHaveBeenCalledTimes(1);
});
