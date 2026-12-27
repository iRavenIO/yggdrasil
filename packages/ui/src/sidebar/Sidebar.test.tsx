// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Sidebar } from './Sidebar';
it('names the groups, marks the present page and is walked by Tab', async () => {
  render(
    <Sidebar
      groups={[
        {
          id: 'g',
          label: 'Access',
          items: [
            { id: 'u', label: 'Users', href: '/u', current: true },
            { id: 'g', label: 'Groups', href: '/g' },
          ],
        },
      ]}
      renderLink={(item, children) => <a href={`#${item.href}`}>{children}</a>}
    />,
  );
  expect(screen.getByRole('list', { name: 'Access' })).toBeDefined();
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement?.getAttribute('aria-current')).toBe('page');
  expect(document.activeElement?.getAttribute('href')).toBe('#/u');
  await user.tab();
  expect(document.activeElement?.textContent).toBe('Groups');
});
