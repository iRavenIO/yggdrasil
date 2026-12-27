// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Card } from './Card';
it('has its roles and names', () => {
  render(
    <Card title="Budget" level={3}>
      Content
    </Card>,
  );
  expect(screen.getByRole('region', { name: 'Budget' })).toBeDefined();
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Budget');
});
