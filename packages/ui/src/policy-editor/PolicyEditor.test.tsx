// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';

import { PolicyEditor, policies } from './PolicyEditor';
import type { PolicyCandidate, PolicyValue } from './PolicyEditor';
import { rebalance } from './weights';

afterEach(cleanup);

const names = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const start: PolicyCandidate[] = names.map((label, index) => ({
  id: label,
  label,
  priority: index + 1,
  // As routes are made: each with 100.
  weight: 100,
}));

let last: PolicyValue;
function Held({ policy }: { policy: PolicyValue['policy'] }) {
  const [value, setValue] = useState<PolicyValue>({ policy, retries: 1, candidates: start });
  return (
    <PolicyEditor
      policy={value.policy}
      retries={value.retries ?? 0}
      candidates={value.candidates.map((one) => ({
        ...start.find((x) => x.id === one.id)!,
        ...one,
      }))}
      onChange={(next) => {
        last = next;
        setValue(next);
      }}
    />
  );
}

const order = () => [...last.candidates].sort((a, b) => a.priority - b.priority).map((c) => c.id);

describe('PolicyEditor', () => {
  test('weights sum to 100 under 1,000 random slider moves', () => {
    const seed = Number(process.env.SEED ?? Date.now() % 1_000_000);
    process.stdout.write(`PolicyEditor seed: ${seed}\n`);
    let state = seed;
    const random = (below: number) => {
      state = (state * 48271 + 1) % 2147483647;
      return state % below;
    };
    render(<Held policy="split" />);
    const sliders = screen.getAllByRole('slider');
    const keys = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];
    let moves = 0;
    for (let step = 0; step < 1000; step += 1) {
      fireEvent.keyDown(sliders[random(sliders.length)]!, { key: keys[random(keys.length)] });
      if (!last) continue;
      moves += 1;
      const given = last.candidates.map((c) => c.weight);
      expect(given.every((w) => Number.isInteger(w) && w >= 0)).toBe(true);
      expect(given.reduce((a, b) => a + b, 0)).toBe(100);
      expect(sliders.reduce((a, s) => a + Number(s.getAttribute('aria-valuenow')), 0)).toBe(100);
    }
    expect(moves).toBeGreaterThan(500);
    // A thousand moves take their time on a busy machine; the limit only ends a test that hangs.
  }, 120_000);

  test('the others are scaled in proportion, and one may be 0', () => {
    expect(rebalance([50, 30, 20], 0, 0)).toEqual([0, 60, 40]);
    expect(rebalance([100, 0, 0], 0, 50)).toEqual([50, 25, 25]);
  });

  test('the order changes by drag', () => {
    render(<Held policy="priority" />);
    const rows = screen.getAllByRole('listitem');
    fireEvent.dragStart(rows[2]!);
    fireEvent.drop(rows[0]!);
    expect(order()).toEqual(['Gamma', 'Alpha', 'Beta', 'Delta']);
  });

  test('the order changes by the keyboard', () => {
    render(<Held policy="priority" />);
    const down = screen.getByRole('button', { name: 'Move Alpha down' });
    down.focus();
    expect(document.activeElement).toBe(down);
    fireEvent.click(down);
    expect(order()).toEqual(['Beta', 'Alpha', 'Gamma', 'Delta']);
    fireEvent.click(screen.getByRole('button', { name: 'Move Delta up' }));
    expect(order()).toEqual(['Beta', 'Alpha', 'Delta', 'Gamma']);
  });

  test.each(policies)('the policy %s shows its own fields', (policy) => {
    render(<Held policy={policy} />);
    expect(screen.queryAllByRole('slider')).toHaveLength(policy === 'split' ? 4 : 0);
    expect(screen.queryAllByRole('button', { name: /^Move / })).toHaveLength(
      policy === 'priority' || policy === 'split' ? 8 : 0,
    );
    expect(screen.queryAllByText(/^Cost now/)).toHaveLength(policy === 'cheapest' ? 4 : 0);
    expect(screen.queryAllByText(/^Speed now/)).toHaveLength(policy === 'fastest' ? 4 : 0);
    expect(screen.queryAllByText(/^Failures now/)).toHaveLength(policy === 'stable' ? 4 : 0);
  });

  test('a weight typed as a number scales the others, and the sum stays 100', () => {
    render(<Held policy="split" />);
    const field = screen.getByRole('spinbutton', { name: 'Weight of Beta as a number' });
    fireEvent.change(field, { target: { value: '70' } });
    expect(last.candidates.map((c) => c.weight)).toEqual([10, 70, 10, 10]);
    fireEvent.change(field, { target: { value: '' } });
    expect(last.candidates.map((c) => c.weight).reduce((a, b) => a + b, 0)).toBe(100);
  });

  test('a split has an order, for what follows the first', () => {
    render(<Held policy="split" />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Alpha down' }));
    expect(order()).toEqual(['Beta', 'Alpha', 'Gamma', 'Delta']);
  });
});

test('every value and its unit is a word the caller can give, and stands alone', () => {
  const candidates = [
    { id: 'a', label: 'A', priority: 1, weight: 100, estCredits: 7, avgMs: 8, failShare: 0.5 },
  ];
  const labels = {
    costValue: (n: number) => `${n} Guthaben`,
    speedValue: (n: number) => `${n} Millisekunden`,
    failureValue: (n: number) => `${n} Prozent`,
    weightValue: (n: number) => `${n} vom Hundert`,
  };
  const at = (policy: PolicyValue['policy']) => (
    <PolicyEditor policy={policy} candidates={candidates} onChange={() => {}} labels={labels} />
  );
  const view = render(at('cheapest'));
  for (const [policy, words] of [
    ['cheapest', '7 Guthaben'],
    ['fastest', '8 Millisekunden'],
    ['stable', '50 Prozent'],
  ] as const) {
    view.rerender(at(policy));
    expect(screen.getByText(words).tagName).toBe('BDI');
  }
  view.rerender(at('split'));
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('100 vom Hundert');
});

test('without words the cost says what it counts', () => {
  const candidates = [{ id: 'a', label: 'A', priority: 1, weight: 100, estCredits: 7 }];
  render(<PolicyEditor policy="cheapest" candidates={candidates} onChange={() => {}} />);
  expect(screen.getByText('7 credits')).toBeTruthy();
});
