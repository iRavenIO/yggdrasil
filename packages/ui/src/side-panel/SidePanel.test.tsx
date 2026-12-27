// @vitest-environment jsdom
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { SidePanel } from './SidePanel';

// tokens.css says at which widths the panel is closed; here the test does.
const closed = (value: string) => {
  document.documentElement.style.setProperty('--panel', value);
  act(() => void window.dispatchEvent(new Event('resize')));
};
afterEach(() => closed('0'));

const sample = (
  <SidePanel title="This step" panel={<a href="#route">Route</a>}>
    <input aria-label="Note" />
  </SidePanel>
);

it('stands beside the page where there is room, without a button', () => {
  render(sample);
  const aside = screen.getByRole('complementary', { name: 'This step' });
  expect(within(aside).getByRole('link', { name: 'Route' })).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('is closed on a narrower window and opens with a button', async () => {
  closed('1');
  render(sample);
  const user = userEvent.setup();
  expect(screen.queryByRole('link', { name: 'Route' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'This step' }));
  const dialog = await screen.findByRole('dialog', { name: 'This step' });
  expect(within(dialog).getByRole('link', { name: 'Route' })).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'This step' }));
});

it('keeps what was typed beside it when the window changes', async () => {
  render(sample);
  await userEvent.setup().type(screen.getByRole('textbox'), 'half a word');
  closed('1');
  expect(screen.getByRole('button', { name: 'This step' })).toBeTruthy();
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'half a word');
});

it('can be opened by the part it belongs to', () => {
  closed('1');
  render(
    <SidePanel title="This step" panel={<a href="#route">Route</a>} open onOpenChange={() => {}}>
      The steps
    </SidePanel>,
  );
  expect(screen.getByRole('dialog', { name: 'This step' })).toBeTruthy();
});

it('is closed on a phone too where it is a sheet', () => {
  document.documentElement.style.setProperty('--phone', '1');
  render(
    <SidePanel sheet title="This step" panel={<a href="#route">Route</a>}>
      <p>Steps</p>
    </SidePanel>,
  );
  expect(screen.queryByRole('link', { name: 'Route' })).toBeNull();
  expect(screen.getByRole('button', { name: 'This step' })).toBeTruthy();
  document.documentElement.style.removeProperty('--phone');
});
