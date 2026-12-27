// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { SecretInput, type SecretInputProps } from './SecretInput';

const secret = 'sk-saved-7f3a9c';

const nowhere = (text: string) => {
  expect(document.body.innerHTML).not.toContain(text);
  for (const input of document.querySelectorAll('input')) expect(input.value).not.toContain(text);
};

it('never renders the saved value, even when a caller hands it over', async () => {
  // A careless caller: the types refuse these, a spread of an object would not be stopped.
  const careless = { saved: true, value: secret, defaultValue: secret, placeholder: secret };
  render(<SecretInput aria-label="Key" {...(careless as SecretInputProps)} />);
  nowhere(secret);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}');
  expect(document.activeElement).toBe(screen.getByLabelText('Key'));
  nowhere(secret);
});

it('takes a new value without writing it into an attribute, and can keep the old one', async () => {
  const change = vi.fn();
  render(<SecretInput aria-label="Key" saved onValueChange={change} />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}new-key');
  expect(change).toHaveBeenLastCalledWith('new-key');
  expect(document.body.innerHTML).not.toContain('new-key');
  await user.tab();
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith('');
  expect(document.querySelector('input')).toBeNull();
});

it('names the replace button by the field and by itself', () => {
  render(
    <Field label="Password">
      <SecretInput saved />
    </Field>,
  );
  expect(screen.getByRole('button', { name: 'Password Replace' })).toBeTruthy();
});

it('shows a saved secret as a sign and a word, never as an empty field', () => {
  render(<SecretInput saved aria-label="Key" />);
  expect(screen.getByText('A value is saved').parentElement!.querySelector('svg')).toBeTruthy();
  expect(document.querySelector('input')).toBeNull();
});
