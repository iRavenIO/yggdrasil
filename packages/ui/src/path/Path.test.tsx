// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Path, type PathStation } from './Path';

const stations: PathStation[] = [
  { id: 'rule', label: 'Rule', state: 'changed', words: 'changed something' },
  { id: 'ceiling', label: 'Ceiling', state: 'stopped', words: 'stopped here', note: 'No room' },
];

test('the small path says each station and its state in words', () => {
  render(<Path stations={stations} label="Path of the call" />);
  expect(
    screen.getByRole('img', {
      name: 'Path of the call. Rule: changed something. Ceiling: stopped here.',
    }),
  ).toBeTruthy();
});

test('the large path is a list; a shape and not a colour tells the states apart', () => {
  const states = ['passed', 'changed', 'retried', 'stopped', 'idle', 'unreached'] as const;
  const all = states.map((state) => ({ id: state, label: state, state, words: state }));
  const { container } = render(<Path size="large" stations={all} label="Path" />);
  expect(screen.getByRole('list', { name: 'Path' }).children).toHaveLength(6);
  const [passed, changed, retried, stopped, idle, unreached] = [
    ...container.querySelectorAll('svg'),
  ].map((one) => one.innerHTML);
  expect(new Set([passed, changed, retried, stopped, unreached]).size).toBe(5);
  // A guard that looked and found nothing was passed too: it is not as a step that was never reached.
  expect(idle).toBe(passed);
});
