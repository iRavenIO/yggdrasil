// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Split } from './Split';
it('has its roles and names', () => {
  render(
    <Split aside="Side" labels={{ aside: 'Seite' }}>
      Main
    </Split>,
  );
  expect(screen.getByRole('complementary', { name: 'Seite' }).textContent).toBe('Side');
});
