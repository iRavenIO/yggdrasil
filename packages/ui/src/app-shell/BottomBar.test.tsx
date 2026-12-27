// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { BottomBar } from './BottomBar';

const items = [{ id: 'a', label: 'Traces', href: '/a' }];

it('"All" is the current one only when the open place is not in the bar', () => {
  const view = render(<BottomBar items={items}>All places</BottomBar>);
  const all = () => screen.getByRole('button', { name: 'All' });
  expect(all().getAttribute('aria-current')).toBeNull();
  view.rerender(
    <BottomBar items={items} elsewhere>
      All places
    </BottomBar>,
  );
  expect(all().getAttribute('aria-current')).toBe('true');
});
