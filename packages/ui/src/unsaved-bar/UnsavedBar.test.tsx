// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { UnsavedBar } from './UnsavedBar';

function Form({ onReview = () => {} }: { onReview?: () => void }) {
  const [value, setValue] = useState('stored');
  return (
    <>
      <label>
        Title
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <UnsavedBar
        show={value !== 'stored'}
        onDiscard={() => setValue('stored')}
        onReview={onReview}
      />
    </>
  );
}

it('is not there until something changed, and then says so politely', async () => {
  render(<Form />);
  // The region of the words is there before, so that they are a change in it.
  const live = screen.getByRole('status');
  expect(live.textContent).toBe('');
  expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  await userEvent.setup().type(screen.getByRole('textbox'), '!');
  expect(live.textContent).toBe('Not saved. Calls still use the old state.');
  expect(screen.getByRole('region', { name: 'Not saved' })).toBeTruthy();
});

it('reviews and discards by the keyboard; discarding gives the focus back', async () => {
  const review = vi.fn();
  render(<Form onReview={review} />);
  const user = userEvent.setup();
  const box = screen.getByRole<HTMLInputElement>('textbox');
  await user.type(box, '!');
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discard' }));
  await user.tab();
  await user.keyboard('{Enter}');
  expect(review).toHaveBeenCalledTimes(1);
  await user.tab({ shift: true });
  await user.keyboard('{Enter}');
  expect(box.value).toBe('stored');
  expect(document.activeElement).toBe(box);
});

it('keeps no room for words that are not there', () => {
  render(
    <UnsavedBar show onDiscard={() => {}} onReview={() => {}}>
      {false}
    </UnsavedBar>,
  );
  expect(screen.getByRole('region', { name: 'Not saved' }).children).toHaveLength(1);
});

it('moves a field that gets the focus out from under the bar', async () => {
  const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
  const at = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
  render(
    <>
      <input aria-label="Low" />
      <UnsavedBar show onDiscard={() => {}} onReview={() => {}} />
    </>,
  );
  const field = screen.getByRole('textbox');
  vi.spyOn(screen.getByRole('region'), 'getBoundingClientRect').mockReturnValue(at(600, 700));
  vi.spyOn(field, 'getBoundingClientRect').mockReturnValue(at(620, 660));
  field.focus();
  await vi.waitFor(() => expect(scroll).toHaveBeenCalledWith(0, 68));
});

it('has no fault that axe finds', async () => {
  const { container } = render(
    <main>
      <UnsavedBar show onDiscard={() => {}} onReview={() => {}}>
        Ines Duarte saved this at 10:42.
      </UnsavedBar>
    </main>,
  );
  expect(screen.getByText('Ines Duarte saved this at 10:42.')).toBeTruthy();
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations).toEqual([]);
});
