// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PageHeader, PageTabs } from './PageHeader';

it('has its roles and names', () => {
  render(<PageHeader title="Users" />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Users');
});

it('has the tabs of its place under the title', () => {
  render(
    <PageTabs value={<nav aria-label="Traces" />}>
      <PageHeader title="Calls" description="Every call" />
    </PageTabs>,
  );
  const tabs = screen.getByRole('navigation', { name: 'Traces' });
  const after = (one: Element) =>
    Boolean(one.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(after(screen.getByRole('heading', { level: 1 }))).toBe(true);
  expect(after(screen.getByText('Every call'))).toBe(true);
});
