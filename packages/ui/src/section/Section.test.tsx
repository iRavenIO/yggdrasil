// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Section } from './Section';
it('has its roles and names', () => {
  render(
    <Section title="Keys" loading>
      Content
    </Section>,
  );
  expect(screen.getByRole('region', { name: 'Keys' })).toBeDefined();
  expect(screen.getByRole('status').textContent).toBe('Loading');
  expect(screen.queryByText('Content')).toBeNull();
});
