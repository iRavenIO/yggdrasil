// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TopBar } from './TopBar';
it('has its roles and names', () => {
  render(<TopBar start="Odin" />);
  expect(screen.getByRole('banner').textContent).toBe('Odin');
});
