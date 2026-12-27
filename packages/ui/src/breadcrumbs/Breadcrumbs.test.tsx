// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Breadcrumbs } from './Breadcrumbs';
it('links the pages above and marks the present one', () => {
  render(
    <Breadcrumbs
      items={[
        { id: 'a', label: 'Access', href: '/a' },
        { id: 'b', label: 'Ada', href: '/a/b' },
      ]}
    />,
  );
  expect(screen.getByRole('link', { name: 'Access' }).getAttribute('href')).toBe('/a');
  expect(screen.queryByRole('link', { name: 'Ada' })).toBeNull();
  expect(screen.getByText('Ada').getAttribute('aria-current')).toBe('page');
});

it('links the last item too when it is not the present page', () => {
  render(<Breadcrumbs linkLast items={[{ id: 'a', label: 'Groups', href: '/groups' }]} />);
  const link = screen.getByRole('link', { name: 'Groups' });
  expect(link.getAttribute('href')).toBe('/groups');
  expect(link.hasAttribute('aria-current')).toBe(false);
});
