// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Progress } from './Progress';
it('gives its value to a screen reader, keeps it in bounds, and none while unknown', () => {
  const view = render(<Progress label="Upgrade" value={150} max={200} />);
  const bar = screen.getByRole('progressbar', { name: 'Upgrade' });
  expect(bar.getAttribute('aria-valuenow')).toBe('150');
  expect(bar.getAttribute('aria-valuetext')).toBe('75%');
  view.rerender(<Progress label="Upgrade" value={900} max={200} />);
  expect(bar.getAttribute('aria-valuenow')).toBe('200');
  view.rerender(<Progress label="Upgrade" />);
  expect(bar.getAttribute('aria-valuenow')).toBeNull();
});
