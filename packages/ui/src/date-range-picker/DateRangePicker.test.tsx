// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { DateRangePicker, type DateRange, type DateRangePickerProps } from './DateRangePicker';

const day = () => document.activeElement?.closest('[data-day]')?.getAttribute('data-day');
const box = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `Period ${name}`, hidden: true });
const calendar = () => screen.getByRole('button', { name: 'Calendar Period', hidden: true });
const alert = () => screen.queryByRole('alert')?.textContent;

function start(props: DateRangePickerProps = {}) {
  const change = vi.fn();
  render(
    <>
      <DateRangePicker
        aria-label="Period"
        locale="en-GB"
        today="2026-12-22"
        onValueChange={change}
        {...props}
      />
      <button>After</button>
    </>,
  );
  return { user: userEvent.setup(), change };
}

async function type(user: ReturnType<typeof userEvent.setup>, from: string, to: string) {
  for (const [name, text] of [
    ['Start', from],
    ['End', to],
  ] as const) {
    await user.clear(box(name));
    if (text) await user.type(box(name), text);
  }
}

describe('the calendar', () => {
  it('takes a start and an end by the keyboard, and says the range', async () => {
    const { user, change } = start();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(calendar());
    await user.keyboard('{Enter}');
    expect(day()).toBe('2026-12-22');
    screen.getByText('Choose the start');
    await user.keyboard('{Enter}');
    const next = screen.getByText(/Choose the end/);
    expect(next.textContent).toBe('22 Dec 2026. Choose the end');
    expect(next.querySelector('bdi')?.textContent).toBe('22 Dec 2026');
    expect(change).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(change).toHaveBeenCalledWith({ from: '2026-12-22', to: '2026-12-29' });
    expect(document.activeElement).toBe(calendar());
    expect([box('Start').value, box('End').value]).toEqual(['22 Dec 2026', '29 Dec 2026']);
    expect(screen.getByRole('status').textContent).toMatch(/^22\s*\S\s*29 December 2026, 8 days$/);
  });

  it('puts two days in order when the later one was chosen first', async () => {
    const { user, change } = start();
    await user.click(calendar());
    await user.keyboard('{Enter}{ArrowUp}{Enter}');
    expect(change).toHaveBeenCalledWith({ from: '2026-12-15', to: '2026-12-22' });
  });

  it('keeps the limits, and one day is a range', async () => {
    const { user, change } = start({ max: '2026-12-23' });
    await user.click(calendar());
    await user.keyboard('{ArrowRight>3/}');
    expect(day()).toBe('2026-12-23');
    await user.keyboard('{Enter}{Enter}');
    expect(change).toHaveBeenCalledWith({ from: '2026-12-23', to: '2026-12-23' });
    expect(screen.getByRole('status').textContent).toBe('23 December 2026, 1 day');
  });

  it('offers no end that makes the range too long', async () => {
    const { user, change } = start({ maxDays: 3 });
    await user.click(calendar());
    await user.keyboard('{Enter}{ArrowRight>9/}');
    expect(day()).toBe('2026-12-24');
    await user.keyboard('{ArrowLeft>9/}');
    expect(day()).toBe('2026-12-20');
    await user.keyboard('{Enter}');
    expect(change).toHaveBeenCalledWith({ from: '2026-12-20', to: '2026-12-22' });
  });

  it('says the ends, the days between and today in words', async () => {
    const { user } = start({ defaultValue: { from: '2026-12-21', to: '2026-12-23' } });
    await user.click(calendar());
    expect(day()).toBe('2026-12-21');
    screen.getByRole('button', { name: 'Monday, 21 December 2026, start' });
    screen.getByRole('button', { name: 'Tuesday, 22 December 2026, today, in the range' });
    screen.getByRole('button', { name: 'Wednesday, 23 December 2026, end' });
    expect(screen.getAllByRole('gridcell', { selected: true })).toHaveLength(3);
    expect(screen.getByRole('grid').getAttribute('aria-multiselectable')).toBe('true');
  });

  it('forgets a start without an end on Escape', async () => {
    const { user, change } = start();
    await user.click(calendar());
    await user.keyboard('{Enter}{Escape}{Enter}');
    screen.getByText('Choose the start');
    expect(change).not.toHaveBeenCalled();
  });

  it('clears', async () => {
    const { user, change } = start({ defaultValue: { from: '2026-12-21', to: '2026-12-23' } });
    await user.click(calendar());
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(change).toHaveBeenCalledWith(null);
    expect([box('Start').value, box('End').value]).toEqual(['', '']);
  });
});

describe('typed days', () => {
  it('are given once, when both are there and the field is left', async () => {
    const { user, change } = start();
    await type(user, '1/12/2026', '2026-12-05');
    expect(change).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(change.mock.calls).toEqual([[{ from: '2026-12-01', to: '2026-12-05' }]]);
    expect([box('Start').value, box('End').value]).toEqual(['1 Dec 2026', '5 Dec 2026']);
  });

  it('are given on Enter', async () => {
    const { user, change } = start();
    await type(user, '1/12/2026', '5/12/2026{Enter}');
    expect(change).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['30/2/2026', '5/12/2026', 'There is no such day. Write it like 22 Dec 2026.', ['Start']],
    ['1/12/2026', 'soon', 'There is no such day. Write it like 22 Dec 2026.', ['End']],
    ['5/12/2026', '1/12/2026', 'The end is before the start', ['Start', 'End']],
    ['5/12/2026', '', 'Give both days.', ['End']],
    ['1/11/2026', '5/12/2026', 'The first possible day is 10 Nov 2026.', ['Start']],
    ['1/12/2026', '23/12/2026', 'The last possible day is 22 Dec 2026.', ['End']],
    ['11/11/2026', '20/12/2026', 'Choose at most 30 days.', ['Start', 'End']],
  ])('%s to %s is not given: %s', async (from, to, words, wrong) => {
    const { user, change } = start({ min: '2026-11-10', max: '2026-12-22', maxDays: 30 });
    await type(user, from, to);
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(alert()).toBe(words);
    expect(change).not.toHaveBeenCalled();
    const invalid = ['Start', 'End'].filter((n) => box(n).getAttribute('aria-invalid') === 'true');
    expect(invalid).toEqual(wrong);
    for (const name of wrong) {
      expect(box(name).getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
    }
    // What was typed stays, to be put right.
    expect(box('Start').value).toBe(from);
  });

  it('a day that does not exist is said before the other field is reached', async () => {
    const { user } = start();
    await user.type(box('Start'), '30/2/2026');
    await user.tab();
    expect(document.activeElement).toBe(box('End'));
    expect(alert()).toMatch(/no such day/);
  });

  it.each([
    ['an end before the start', '24/12/2026', '20/12/2026', 'The end is before the start'],
    ['one day alone', '24/12/2026', '', 'Give both days.'],
  ])('%s is still said after a look at the calendar', async (_, from, to, text) => {
    const range = { from: '2026-12-01', to: '2026-12-02' };
    const { user, change } = start({ defaultValue: range });
    await type(user, from, to);
    await user.click(calendar());
    await user.click(document.body);
    expect(screen.queryByRole('grid')).toBeNull();
    expect(alert()).toBe(text);
    expect(change).not.toHaveBeenCalled();
    // The error goes with a day of the calendar.
    await user.click(calendar());
    await user.keyboard('{Enter}{Enter}');
    expect(alert()).toBeUndefined();
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('that are wrong go with the button that clears', async () => {
    const { user, change } = start({ defaultValue: { from: '2026-12-01', to: '2026-12-02' } });
    await type(user, '24/12/2026', '20/12/2026');
    await user.click(calendar());
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(change).toHaveBeenLastCalledWith(null);
    expect([box('Start').value, box('End').value]).toEqual(['', '']);
    expect(alert()).toBeUndefined();
  });

  it('keep a limit that is worked out when it is used', async () => {
    let last = '2026-12-22';
    const { user, change } = start({ max: () => last });
    await type(user, '2026-12-22', '2026-12-23');
    last = '2026-12-23';
    await user.keyboard('{Enter}');
    expect(alert()).toBeUndefined();
    expect(change).toHaveBeenCalledWith({ from: '2026-12-22', to: '2026-12-23' });
  });

  it('both emptied is no range', async () => {
    const { user, change } = start({ defaultValue: { from: '2026-12-21', to: '2026-12-23' } });
    await type(user, '', '');
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(change).toHaveBeenCalledWith(null);
  });

  it('a field that is only passed changes nothing, whatever it was given', async () => {
    const { user, change } = start({
      defaultValue: { from: '2020-12-21', to: '2030-12-23' },
      max: '2026-12-22',
      maxDays: 5,
    });
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(change).not.toHaveBeenCalled();
    expect(alert()).toBeUndefined();
  });

  it('gives way when the range changes from outside', async () => {
    let set: (range: DateRange) => void = () => {};
    const Holder = () => {
      const [value, setValue] = useState<DateRange>({ from: '2026-12-01', to: '2026-12-02' });
      set = setValue;
      return <DateRangePicker aria-label="Period" locale="en-GB" value={value} />;
    };
    render(<Holder />);
    const user = userEvent.setup();
    await user.clear(box('Start'));
    await user.type(box('Start'), 'x{Enter}');
    expect(alert()).toMatch(/no such day/);
    act(() => set({ from: '2026-12-03', to: '2026-12-04' }));
    expect(box('Start').value).toBe('3 Dec 2026');
    expect(alert()).toBeUndefined();
  });
});

it('says when the given end is before the start', () => {
  start({ defaultValue: { from: '2026-12-22', to: '2026-12-01' } });
  expect(alert()).toBe('The end is before the start');
  expect(box('End').getAttribute('aria-invalid')).toBe('true');
});

it('a label leads to the first field and names both', async () => {
  render(
    <Field label="Period">
      <DateRangePicker locale="en-GB" />
    </Field>,
  );
  await userEvent.setup().click(screen.getByText('Period'));
  expect(document.activeElement).toBe(box('Start'));
  screen.getByRole('group', { name: 'Period' });
  box('End');
  calendar();
});
