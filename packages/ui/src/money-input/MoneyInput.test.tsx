// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { formatDollars, parseDollars } from './money';
import { MoneyInput } from './MoneyInput';

const exact: [string, number][] = [
  ['0.1', 100_000],
  ['0.01', 10_000],
  ['1234.56', 1_234_560_000],
  ['0.000001', 1],
  ['.5', 500_000],
  ['12.', 12_000_000],
  ['1.0000010', 1_000_001],
  ['0.29', 290_000],
  ['9007199254.740991', Number.MAX_SAFE_INTEGER],
];
const refused: [string, string][] = [
  ['0.0000001', 'decimals'],
  ['-1', 'negative'],
  ['abc', 'format'],
  ['1e3', 'format'],
  ['1,5', 'format'],
  ['.', 'format'],
  ['9007199254.740992', 'large'],
];

describe('dollars and credits', () => {
  it.each(exact)('%s dollars is %i credits', (text, credits) => {
    expect(parseDollars(text)).toEqual({ credits, error: null });
    expect(parseDollars(formatDollars(credits)).credits).toBe(credits);
  });
  it.each(refused)('refuses %s: %s', (text, error) => {
    expect(parseDollars(text)).toEqual({ credits: null, error });
  });
  it('writes two decimals at least', () => {
    expect([0, 1, 100_000, 5_000_000].map(formatDollars)).toEqual([
      '0.00',
      '0.000001',
      '0.10',
      '5.00',
    ]);
  });
});

describe('MoneyInput', () => {
  it('takes dollars by the keyboard and gives credits', async () => {
    const change = vi.fn();
    render(<MoneyInput aria-label="Ceiling" onValueChange={change} />);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('1234.56');
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Ceiling' });
    expect(change).toHaveBeenLastCalledWith(1_234_560_000, null);
    expect(input.title).toBe('1234560000 credits');
    await user.keyboard('7891');
    expect(change).toHaveBeenLastCalledWith(1_234_567_891, null);
    await user.keyboard('1');
    expect(change).toHaveBeenLastCalledWith(null, 'decimals');
  });

  it('says why letters are refused', async () => {
    render(<MoneyInput aria-label="Ceiling" />);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('ten');
    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input.value).toBe('ten');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toMatch(/digits/);
  });

  it('takes a new value from outside', () => {
    const { rerender } = render(<MoneyInput aria-label="Ceiling" value={1} />);
    rerender(<MoneyInput aria-label="Ceiling" value={2_500_000} />);
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('2.50');
  });
});
