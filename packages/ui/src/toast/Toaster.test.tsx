// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { composeStories } from '@storybook/react-vite';
import axe from 'axe-core';
import type { ComponentType } from 'react';
import { cutBy } from '../test/not-cut';
import { dismissToast, toast } from './toast';
import { Toaster } from './Toaster';
const files = import.meta.glob<Parameters<typeof composeStories>[0]>('./Toaster.stories.tsx', {
  eager: true,
});
const stories = composeStories(Object.values(files)[0]!) as unknown as Record<
  string,
  ComponentType
>;

afterEach(() => act(() => void dismissToast()));

const region = () => screen.getByRole('region', { name: /Notifications/ });
const shown = () => document.querySelector('[data-sonner-toast]:not([data-removed="true"])');

it('is announced, and is closed by the keyboard', async () => {
  render(<Toaster />);
  // The region is there before the message, so that the message is a change in it.
  const live = region();
  expect(live.getAttribute('aria-live')).toBe('polite');
  act(() => void toast({ title: 'Not saved', text: 'The name is taken.', tone: 'danger' }));
  await waitFor(() => expect(live.textContent).toContain('Error: Not saved'));
  const close = screen.getByRole('button', { name: 'Close notification' });
  const user = userEvent.setup();
  await user.keyboard('{Alt>}t{/Alt}');
  for (let press = 0; press < 3 && document.activeElement !== close; press += 1) await user.tab();
  expect(document.activeElement).toBe(close);
  await user.keyboard('{Enter}');
  await waitFor(() => expect(shown()).toBeNull());
});

describe.each(['light', 'dark'])('axe with a toast shown, %s', (theme) => {
  it.each(['Success', 'Failure', 'German'])('%s', async (name) => {
    document.documentElement.dataset.theme = theme;
    const Story = stories[name]!;
    render(<Story />);
    await waitFor(() => expect(shown()).not.toBeNull());
    const result = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    if (name === 'German') expect(cutBy(document.body)).toEqual([]);
  });
});

it('offers an action by the keyboard, such as Undo', async () => {
  let undone = 0;
  render(<Toaster />);
  act(
    () => void toast({ title: 'Saved', action: { label: 'Undo', onClick: () => (undone += 1) } }),
  );
  const button = await screen.findByRole('button', { name: 'Undo' });
  const user = userEvent.setup();
  button.focus();
  await user.keyboard('{Enter}');
  expect(undone).toBe(1);
});
