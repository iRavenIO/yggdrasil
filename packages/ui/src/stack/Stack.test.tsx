// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Stack } from './Stack';
it('has its roles and names', () => {
  render(
    <Stack direction="row">
      <button>A</button>
    </Stack>,
  );
  expect(screen.getByRole('button').parentElement?.className).toContain('flex-row');
});
