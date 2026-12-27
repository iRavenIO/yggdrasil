// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstDayOfWeek, parsePlain, readDate, toPlain, writeDate } from '../calendar/date';
import { DocumentDirection } from '../document-direction/DocumentDirection';
import { Field } from '../field/Field';
import { DatePicker, type DatePickerProps } from './DatePicker';

const zone = process.env.TZ;
afterEach(() => {
  document.documentElement.removeAttribute('dir');
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

/** The day that has the focus. */
const day = () => document.activeElement?.closest('[data-day]')?.getAttribute('data-day');
const field = () => screen.getByRole<HTMLInputElement>('textbox', { hidden: true });
const calendar = () => screen.getByRole('button', { name: 'Calendar Start', hidden: true });

function start(props: DatePickerProps = {}) {
  render(<DatePicker aria-label="Start" locale="en-GB" today="2026-12-22" {...props} />);
  return userEvent.setup();
}

async function open(props: DatePickerProps = {}) {
  const user = start(props);
  await user.tab();
  await user.tab();
  expect(document.activeElement).toBe(calendar());
  await user.keyboard('{Enter}');
  return user;
}

describe('the calendar by the keyboard', () => {
  it('moves by day, week, month and year, chooses, and gives the focus back', async () => {
    const change = vi.fn();
    const user = await open({ onValueChange: change });
    expect(day()).toBe('2026-12-22');
    const steps: [string, string][] = [
      ['{ArrowRight}', '2026-12-23'],
      ['{ArrowLeft}', '2026-12-22'],
      ['{ArrowDown}', '2026-12-29'],
      ['{ArrowDown}', '2027-01-05'],
      ['{ArrowUp}', '2026-12-29'],
      ['{Home}', '2026-12-28'],
      ['{End}', '2027-01-03'],
      ['{PageUp}', '2026-12-03'],
      ['{PageDown}', '2027-01-03'],
      ['{Shift>}{PageDown}{/Shift}', '2028-01-03'],
    ];
    for (const [key, expected] of steps) {
      await user.keyboard(key);
      expect(day(), key).toBe(expected);
    }
    await user.keyboard('{Enter}');
    expect(change).toHaveBeenLastCalledWith('2028-01-03', null);
    expect(document.activeElement).toBe(calendar());
    expect(field().value).toBe('3 Jan 2028');
    expect(screen.getByRole('status').textContent).toBe('Monday, 3 January 2028');

    await user.keyboard('{Enter}{ArrowRight}{Escape}');
    expect(screen.queryByRole('grid')).toBeNull();
    expect(document.activeElement).toBe(calendar());
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('reaches every day of a year', async () => {
    const user = await open({ defaultValue: '2028-01-01' });
    const seen = new Set([day()]);
    for (let i = 1; i < 366; i++) {
      await user.keyboard('{ArrowRight}');
      seen.add(day());
    }
    expect(seen.size).toBe(366);
    expect(day()).toBe('2028-12-31');
  });

  it('reaches 29 February, and leaves it for the 28th a year later', async () => {
    const user = await open({ defaultValue: '2028-01-31' });
    await user.keyboard('{PageDown}');
    expect(day()).toBe('2028-02-29');
    await user.keyboard('{Shift>}{PageDown}{/Shift}');
    expect(day()).toBe('2029-02-28');
  });

  it('does not pass a limit, and a day outside says that it cannot be chosen', async () => {
    const change = vi.fn();
    const user = await open({ min: '2026-12-20', max: '2026-12-24', onValueChange: change });
    for (const key of ['{PageUp}', '{PageDown}']) {
      await user.keyboard(key);
      expect(day()).toBe('2026-12-22');
    }
    await user.keyboard('{ArrowRight>5/}');
    expect(day()).toBe('2026-12-24');
    await user.keyboard('{ArrowLeft>9/}');
    expect(day()).toBe('2026-12-20');
    const outside = screen.getByRole<HTMLButtonElement>('button', { name: /25 December/ });
    expect(outside.disabled).toBe(true);
    await user.click(outside);
    expect(change).not.toHaveBeenCalled();
    for (const name of ['Previous month', 'Next month']) {
      expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('by a page goes to the nearest open day of that month or year', async () => {
    const user = await open({ value: '2026-11-28', min: '2025-11-30', max: '2026-12-23' });
    await user.keyboard('{PageDown}');
    expect(day()).toBe('2026-12-23');
    screen.getByRole('grid', { name: 'December 2026' });
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{Shift>}{PageUp}{/Shift}');
    expect(day()).toBe('2025-11-30');
  });

  it('by a page to a month without an open day stays, and says so', async () => {
    const user = await open({ value: '2026-12-23', max: '2026-12-23' });
    await user.keyboard('{PageDown}');
    expect(day()).toBe('2026-12-23');
    const said = () => screen.getAllByRole('status').map((one) => one.textContent);
    expect(said()).toContain('No day can be chosen in January 2027.');
    await user.keyboard('{Shift>}{PageDown}{/Shift}');
    expect(said()).toContain('No day can be chosen in December 2027.');
    await user.keyboard('{ArrowLeft}');
    expect(said().join('')).not.toContain('No day');
  });

  it('keeps a limit that is worked out when it is used', async () => {
    const change = vi.fn();
    let last = '2026-12-22';
    const user = start({ max: () => last, onValueChange: change });
    last = '2026-12-23';
    await user.type(field(), '2026-12-23');
    expect(change).toHaveBeenLastCalledWith('2026-12-23', null);
  });

  it('opens on the nearest day when today is outside the limits', async () => {
    await open({ min: '2027-03-10' });
    expect(day()).toBe('2027-03-10');
  });

  it('turns the arrows round from right to left', async () => {
    document.documentElement.dir = 'rtl';
    render(
      <DocumentDirection>
        <DatePicker aria-label="Start" locale="en-GB" today="2026-12-22" />
      </DocumentDirection>,
    );
    const user = userEvent.setup();
    await user.click(calendar());
    await user.keyboard('{ArrowLeft}');
    expect(day()).toBe('2026-12-23');
  });

  it('says today and the chosen day in words', async () => {
    await open({ defaultValue: '2026-12-24' });
    screen.getByRole('button', { name: 'Thursday, 24 December 2026, chosen' });
    screen.getByRole('button', { name: 'Tuesday, 22 December 2026, today' });
    expect(screen.getAllByRole('gridcell', { selected: true })).toHaveLength(1);
  });

  it('is as high in a month of four weeks as in one of six', async () => {
    const user = await open({ defaultValue: '2027-02-10' });
    expect(screen.getAllByRole('row')).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getAllByRole('row')).toHaveLength(6);
  });
});

describe('the language', () => {
  const headers = () =>
    screen.getAllByRole('columnheader', { hidden: true }).map((h) => h.getAttribute('aria-label'));

  it.each([
    ['en-GB', 'Monday', 'December 2026', 'Tuesday, 22 December 2026, today'],
    ['en-US', 'Sunday', 'December 2026', 'Tuesday, December 22, 2026, today'],
    ['de', 'Montag', 'Dezember 2026', 'Dienstag, 22. Dezember 2026, today'],
    ['nl', 'maandag', 'december 2026', 'dinsdag 22 december 2026, today'],
  ])('%s gives the first day of the week and the names', async (locale, first, month, name) => {
    await open({ locale });
    expect(headers()[0]).toBe(first);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('grid', { name: month }).closest('[lang]')?.getAttribute('lang')).toBe(
      locale,
    );
    dialog.getByRole('button', { name });
  });

  it('starts the week on Sunday in the United States', async () => {
    expect(firstDayOfWeek('de-DE')).toBe(1);
    expect(firstDayOfWeek('en-US')).toBe(0);
    const user = await open({ locale: 'en-US' });
    await user.keyboard('{Home}');
    expect(day()).toBe('2026-12-20');
  });
});

// The days on which the clocks change there; in Santiago there is no midnight on one of them.
describe.each([
  ['America/Santiago', '2026-09-05', '2026-09-06', '2026-09-07'],
  ['America/Santiago', '2026-04-04', '2026-04-05', '2026-04-06'],
  ['Europe/Berlin', '2026-03-28', '2026-03-29', '2026-03-30'],
  ['Europe/Berlin', '2026-10-24', '2026-10-25', '2026-10-26'],
  ['Pacific/Auckland', '2026-09-26', '2026-09-27', '2026-09-28'],
  ['America/Los_Angeles', '2026-10-31', '2026-11-01', '2026-11-02'],
  ['Asia/Kolkata', '2026-12-30', '2026-12-31', '2027-01-01'],
  ['Asia/Kathmandu', '2026-12-30', '2026-12-31', '2027-01-01'],
])('in %s around %s', (timeZone, before, change, after) => {
  it('steps one day at a time and keeps the plain date', async () => {
    process.env.TZ = timeZone;
    expect(toPlain(parsePlain(change)!)).toBe(change);
    const chosen = vi.fn();
    const user = await open({ defaultValue: before, onValueChange: chosen });
    await user.keyboard('{ArrowRight}');
    expect(day()).toBe(change);
    await user.keyboard('{ArrowRight}');
    expect(day()).toBe(after);
    await user.keyboard('{ArrowLeft}{Enter}');
    expect(chosen).toHaveBeenCalledWith(change, null);
  });
});

describe('a typed day', () => {
  it('is taken as it is typed, and is written with the name of the month on leaving', async () => {
    const change = vi.fn();
    const user = start({ onValueChange: change });
    await user.type(field(), '3/4/2027');
    expect(change).toHaveBeenLastCalledWith('2027-04-03', null);
    expect(field().value).toBe('3/4/2027');
    await user.tab();
    expect(field().value).toBe('3 Apr 2027');
    expect(screen.getByRole('status').textContent).toBe('Saturday, 3 April 2027');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('that does not exist is given as none, with the reason, and is said on leaving', async () => {
    const change = vi.fn();
    const user = start({ onValueChange: change, defaultValue: '2027-02-01' });
    await user.clear(field());
    expect(change).toHaveBeenLastCalledWith('', null);
    await user.type(field(), '30 Feb 2027');
    expect(change).toHaveBeenLastCalledWith('', 'noSuchDay');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.tab();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('There is no such day. Write it like 22 Dec 2026.');
    expect(field().value).toBe('30 Feb 2027');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('outside the limits says the limit', async () => {
    const change = vi.fn();
    const user = start({ min: '2026-12-20', max: '2026-12-24', onValueChange: change });
    await user.type(field(), '2026-12-19{Enter}');
    expect(screen.getByRole('alert').textContent).toBe('The first possible day is 20 Dec 2026.');
    expect(change).toHaveBeenLastCalledWith('', 'tooEarly');
    await user.clear(field());
    await user.type(field(), '2026-12-25{Enter}');
    expect(screen.getByRole('alert').textContent).toBe('The last possible day is 24 Dec 2026.');
    expect(change).toHaveBeenLastCalledWith('', 'tooLate');
  });

  it('that is wrong does not send the form by Enter', async () => {
    const send = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={send}>
        <DatePicker aria-label="Start" locale="en-GB" />
      </form>,
    );
    const user = userEvent.setup();
    await user.type(field(), '31.6.2027{Enter}');
    expect(send).not.toHaveBeenCalled();
    screen.getByRole('alert');
    await user.clear(field());
    await user.type(field(), '30.6.2027{Enter}');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('stays when the holder keeps what it was given, and gives way to a new value', async () => {
    let set: (day: string) => void = () => {};
    const Holder = () => {
      const [value, setValue] = useState('2027-01-05');
      set = setValue;
      return (
        <DatePicker aria-label="Start" locale="en-GB" value={value} onValueChange={setValue} />
      );
    };
    render(<Holder />);
    const user = userEvent.setup();
    await user.clear(field());
    await user.type(field(), 'nonsense');
    await user.tab();
    expect(field().value).toBe('nonsense');
    const { act } = await import('@testing-library/react');
    act(() => set('2027-01-06'));
    expect(field().value).toBe('6 Jan 2027');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has the name, the help and the example for a screen reader', () => {
    render(
      <Field label="Works until" help="The key ends then.">
        <DatePicker locale="de" today="2026-12-22" />
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Works until' });
    const words = input
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)!.textContent);
    expect(words).toEqual(['The key ends then.', 'For example 22.12.2026']);
    screen.getByRole('button', { name: 'Calendar Works until' });
  });
});

describe('reading a day', () => {
  it.each([
    ['en-GB', '22/12/2026'],
    ['en-GB', '22 Dec 2026'],
    ['en-GB', ' 22 december 2026 '],
    ['en-US', '12/22/2026'],
    ['en-US', 'Dec 22, 2026'],
    ['en-US', 'December 22 2026'],
    ['de', '22.12.2026'],
    ['de', '22. Dezember 2026'],
    ['de', '22. Dez. 2026'],
    ['nl', '22-12-2026'],
    ['nl', '22 dec 2026'],
    ['de', '2026-12-22'],
    ['en-US', '2026-12-22'],
  ])('%s: "%s"', (locale, text) => {
    expect(readDate(locale, text)).toBe('2026-12-22');
  });

  it.each([
    '',
    '22',
    '22/12',
    '22/12/26',
    '30/2/2027',
    '29 Feb 2027',
    '0/1/2027',
    '1/13/2027',
    '22 Foo 2026',
    '22 Dec 2026 5',
    '22?12?2026',
    '99999-01-01',
    '-5/12/2026',
    '0026-03-01',
    '1/3/0026',
    '1 Mar 0099',
    '1899-12-31',
  ])('refuses "%s"', (text) => {
    expect(readDate('en-GB', text)).toBeUndefined();
  });

  it.each([
    'en-GB',
    'en-US',
    'en',
    'de',
    'de-AT',
    'nl',
    'fr',
    'es',
    'pt',
    'tr',
    'pl',
    'ar',
    'fa',
    'th',
    'ja',
  ])('reads every day of a year as %s writes it', (locale) => {
    const wrong: string[] = [];
    for (
      let at = new Date(2028, 0, 1, 12);
      at.getFullYear() === 2028;
      at.setDate(at.getDate() + 1)
    ) {
      const text = writeDate(locale, at);
      if (readDate(locale, text) !== toPlain(at)) wrong.push(text);
    }
    expect(wrong).toEqual([]);
  });

  it('refuses a text that is not a plain date', () => {
    expect(parsePlain('2026-02-29')).toBeUndefined();
    expect(parsePlain('2026-2-9')).toBeUndefined();
    expect(parsePlain('0026-03-01')).toBeUndefined();
    expect(parsePlain('1900-01-01')).toBeDefined();
  });
});
