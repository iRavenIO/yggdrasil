// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { SecretOnce } from './SecretOnce';
const secret = 'sk-once-9d41bc';

const nowhere = () => {
  expect(document.documentElement.innerHTML).not.toContain(secret);
  for (const input of document.querySelectorAll('input')) expect(input.value).not.toContain(secret);
};

it('copies the secret, and after it is closed the secret is nowhere in the DOM', async () => {
  const close = vi.fn();
  // The caller keeps passing the secret: it must not come back.
  const view = render(<SecretOnce secret={secret} onClose={close} />);
  const user = userEvent.setup();
  const write = vi.spyOn(navigator.clipboard, 'writeText');
  await user.click(screen.getByRole('button', { name: 'Copy' }));
  expect(write).toHaveBeenCalledWith(secret);
  expect(screen.getByRole('status').textContent).toBe('Copied');
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog').textContent).toContain(secret);
  screen.getByRole('button', { name: 'I have saved it' }).focus();
  await user.keyboard('{Enter}');
  expect(close).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  nowhere();
  view.rerender(<SecretOnce secret={secret} onClose={close} />);
  nowhere();
});

it.each(['refused', 'absent'])(
  'says so when the clipboard is %s, and selects the text',
  async (how) => {
    render(<SecretOnce secret={secret} onClose={() => {}} />);
    const user = userEvent.setup();
    if (how === 'refused') {
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refused'));
    } else {
      vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(undefined as never);
    }
    window.getSelection()?.removeAllRanges();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('status').textContent).toContain('Select the text');
    expect(window.getSelection()?.toString()).toBe(secret);
  },
);
