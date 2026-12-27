// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('is pressed by Enter and by Space', async () => {
    const press = vi.fn();
    render(<Button onClick={press}>Save</Button>);
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(press).toHaveBeenCalledTimes(2);
  });

  it('refuses a second press while loading, and keeps the focus', async () => {
    const press = vi.fn();
    const send = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    const view = (loading: boolean) => (
      <form onSubmit={send}>
        <Button type="submit" loading={loading} onClick={press}>
          Save
        </Button>
      </form>
    );
    const { rerender } = render(view(false));
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('{Enter}');
    rerender(view(true));
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(screen.getByRole('button'));
    expect(press).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Save/ }));
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true');
  });

  it.each(['primary', 'secondary', 'danger'] as const)(
    'when %s cannot be pressed it has one look, without an accent',
    (variant) => {
      render(
        <Button variant={variant} disabled>
          Save
        </Button>,
      );
      const look = screen.getByRole('button').className;
      for (const one of [
        'disabled:bg-quiet',
        'disabled:text-text-3',
        'disabled:border-transparent',
      ])
        expect(look).toContain(one);
      expect(look).not.toContain('opacity');
    },
  );

  it('the usual one and a danger have the same line', () => {
    render(
      <>
        <Button>Cancel</Button>
        <Button variant="danger">Delete</Button>
      </>,
    );
    for (const one of screen.getAllByRole('button'))
      expect(one.className).toContain('border-(--line-button,var(--color-border))');
  });
});
