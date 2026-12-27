// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { Slider } from './Slider';

it('moves by arrows and Page keys and stops at the limits', async () => {
  const change = vi.fn();
  render(
    <Field label="Weight">
      <Slider defaultValue={50} min={10} max={90} step={2} onValueChange={change} />
    </Field>,
  );
  const user = userEvent.setup();
  await user.tab();
  const thumb = screen.getByRole('slider', { name: 'Weight' });
  const now = () => thumb.getAttribute('aria-valuenow');
  await user.keyboard('{ArrowRight}');
  expect(now()).toBe('52');
  await user.keyboard('{ArrowLeft}{ArrowDown}');
  expect(now()).toBe('48');
  await user.keyboard('{PageUp}');
  expect(now()).toBe('68');
  await user.keyboard('{PageDown}');
  expect(now()).toBe('48');
  await user.keyboard('{End}{ArrowRight}{PageUp}');
  expect(now()).toBe('90');
  await user.keyboard('{Home}{ArrowLeft}{PageDown}');
  expect(now()).toBe('10');
  expect(change).toHaveBeenLastCalledWith(10);
  expect(thumb.getAttribute('aria-valuetext')).toBe('10');
});
