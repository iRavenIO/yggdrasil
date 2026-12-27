// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { StatusLine } from './StatusLine';

const items = [
  { id: 'a', tone: 'info' as const, text: 'An upgrade is running.' },
  { id: 'b', tone: 'danger' as const, text: 'A ceiling is reached.', action: <a href="/x">See</a> },
  { id: 'c', tone: 'warning' as const, text: 'The traces do not answer.' },
];

test('shows the heaviest, and tells a screen reader every one', () => {
  render(<StatusLine items={items} />);
  expect(screen.getByRole('button').textContent).toBe('A ceiling is reached.and 2 more');
  expect(screen.getByRole('alert').textContent).toContain('Error: A ceiling is reached.');
  expect(screen.getAllByRole('status').map((one) => one.textContent)).toEqual([
    'Warning: The traces do not answer.',
    'Information: An upgrade is running.',
  ]);
});

test('a press opens all of them in full', async () => {
  render(<StatusLine items={items} />);
  await userEvent.click(screen.getByRole('button'));
  const list = within(screen.getByRole('dialog', { name: 'All messages' })).getAllByRole(
    'listitem',
  );
  expect(list.map((one) => one.textContent)).toEqual([
    'A ceiling is reached.See',
    'The traces do not answer.',
    'An upgrade is running.',
  ]);
});

test('nothing to say is nothing', () => {
  const { container } = render(<StatusLine items={[]} />);
  expect(container.childElementCount).toBe(0);
});
