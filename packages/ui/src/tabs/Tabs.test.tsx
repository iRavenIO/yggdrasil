// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';
const tabs = ['One', 'Two', 'Off', 'Three'].map((label) => ({
  id: label,
  label,
  content: <p>{label} content</p>,
  disabled: label === 'Off',
}));

it('moves by the arrows, Home and End, past a disabled tab, and round', async () => {
  render(<Tabs tabs={tabs} />);
  const user = userEvent.setup();
  const at = async (name: string) => {
    await waitFor(() => expect(document.activeElement?.textContent).toBe(name));
    expect(screen.getByRole('tabpanel').textContent).toBe(`${name} content`);
  };
  await user.tab();
  await at('One');
  await user.keyboard('{ArrowRight}');
  await at('Two');
  await user.keyboard('{ArrowRight}');
  await at('Three');
  await user.keyboard('{ArrowRight}');
  await at('One');
  await user.keyboard('{ArrowLeft}');
  await at('Three');
  await user.keyboard('{Home}');
  await at('One');
  await user.keyboard('{End}');
  await at('Three');
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('tabpanel'));
});

it('brings the chosen one into view where the row is moved sideways', () => {
  const wide = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(600);
  const seen = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  const place = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      return this.role === 'tab' || this.getAttribute('role') === 'tab'
        ? new DOMRect(400, 0, 80, 32)
        : new DOMRect(0, 0, 300, 40);
    });
  render(
    <Tabs
      defaultValue="b"
      tabs={[
        { id: 'a', label: 'One', content: null },
        { id: 'b', label: 'Two', content: null },
      ]}
    />,
  );
  expect(screen.getByRole('tablist').scrollLeft).toBe(196);
  for (const one of [wide, seen, place]) one.mockRestore();
});
