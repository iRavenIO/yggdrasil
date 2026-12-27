// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Textarea } from './Textarea';

it('is reached by Tab and takes typing', async () => {
  render(<Textarea aria-label="Description" />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('hello');
  const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Description' });
  expect(document.activeElement).toBe(box);
  expect(box.value).toBe('hello');
});
