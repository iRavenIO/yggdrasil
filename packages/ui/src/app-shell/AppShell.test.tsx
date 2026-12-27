// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AppShell } from './AppShell';
it('has a first link that jumps to the content and leaves the address alone', async () => {
  render(
    <AppShell topBar={null} sidebar={<a href="/x">X</a>}>
      Content
    </AppShell>,
  );
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement?.textContent).toBe('Skip to content');
  await user.keyboard('{Enter}');
  expect(document.activeElement).toBe(screen.getByRole('main'));
  expect(window.location.hash).toBe('');
});

it('keeps the place of the line above the page when nothing is said', () => {
  const above = () => screen.getByRole('main').previousElementSibling!;
  const view = render(<AppShell sidebar={null}>Content</AppShell>);
  const place = above().className;
  expect(above().textContent).toBe('');
  view.rerender(
    <AppShell sidebar={null} banners={<p>A product does not answer.</p>}>
      Content
    </AppShell>,
  );
  expect(above().textContent).toBe('A product does not answer.');
  expect(above().className).toBe(place);
});
