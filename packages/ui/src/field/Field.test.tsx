// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Input } from '../input/Input';
import { Field } from './Field';

it('names its control and ties help and error to it', async () => {
  render(
    <Field label="Name" help="Shown to others." error="A name is needed.">
      <Input />
    </Field>,
  );
  await userEvent.setup().tab();
  const input = screen.getByRole('textbox', { name: 'Name' });
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  const described = input.getAttribute('aria-describedby')!.split(' ');
  expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
    'Shown to others.',
    'A name is needed.',
  ]);
});

it('has a sign before the error, and fills its box when asked', () => {
  render(
    <Field label="Code" error="Enter the setup code." wide>
      <Input />
    </Field>,
  );
  expect(screen.getByRole('alert').querySelector('svg')).toBeTruthy();
  expect(document.querySelector('[data-ui=field]')!.className).toContain('max-w-full');
});
