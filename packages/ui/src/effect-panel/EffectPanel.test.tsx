// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { expect, it } from 'vitest';
import { EffectPanel } from './EffectPanel';

const panel = () => (
  <main>
    <h1>support-reply</h1>
    <EffectPanel title="What would happen" effect={<a href="#calls">See the calls</a>}>
      <input aria-label="Title" />
    </EffectPanel>
  </main>
);

it('names the effect for a screen reader, with a heading of its own', () => {
  render(panel());
  const aside = screen.getByRole('complementary', { name: 'What would happen' });
  expect(within(aside).getByRole('heading', { level: 2 }).textContent).toBe('What would happen');
});

it('comes after the form, for the keyboard and for a narrow screen', async () => {
  render(panel());
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('textbox'));
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('link'));
});

it('has no fault that axe finds', async () => {
  const { container } = render(panel());
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations).toEqual([]);
});
