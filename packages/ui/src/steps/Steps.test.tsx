// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Steps } from './Steps';
const steps = [
  { id: 'a', label: 'Licence' },
  { id: 'b', label: 'Database' },
  { id: 'c', label: 'Administrator' },
];

it('tells a screen reader the present step and the state of the others', () => {
  const view = render(<Steps steps={steps} current="b" />);
  const items = () => screen.getAllByRole('listitem');
  expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, 'step', null]);
  expect(items().map((item) => item.querySelector('.sr-only')?.textContent)).toEqual([
    ', Done',
    ', Present step',
    ', Not started',
  ]);
  expect(screen.getByRole('status').textContent).toBe('Step 2 of 3: Database');
  view.rerender(<Steps steps={steps} current="c" failed />);
  expect(items()[2]!.getAttribute('aria-current')).toBe('step');
  expect(items()[2]!.textContent).toContain('Failed');
  expect(screen.getByRole('status').textContent).toBe('Step 3 of 3: Administrator');
});

it('says the state given for a step, whatever its place', () => {
  const given = steps.map((step, index) => ({ ...step, done: index === 2 }));
  render(<Steps steps={given} current="b" />);
  const states = screen.getAllByRole('listitem').map((item) => item.querySelector('.sr-only'));
  expect(states.map((state) => state?.textContent)).toEqual([
    ', Not started',
    ', Present step',
    ', Done',
  ]);
});
