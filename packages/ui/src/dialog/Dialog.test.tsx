// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { useState } from 'react';
import { Button } from '../button/Button';
import { Drawer } from '../drawer/Drawer';
import { Input } from '../input/Input';
import { Dialog, DialogWords } from './Dialog';
it('holds the focus inside, closes by Escape and gives the focus back to its trigger', async () => {
  render(
    <>
      <Dialog trigger={<Button>Open</Button>} title="Rename" footer={<Button>Save</Button>}>
        <Input aria-label="Name" />
      </Dialog>
      <Button>Outside</Button>
    </>,
  );
  const user = userEvent.setup();
  await user.tab();
  const trigger = document.activeElement;
  await user.keyboard('{Enter}');
  const dialog = screen.getByRole('dialog', { name: 'Rename' });
  const seen = new Set<Element | null>();
  for (let press = 0; press < 7; press += 1) {
    await user.tab({ shift: press > 4 });
    expect(dialog.contains(document.activeElement)).toBe(true);
    seen.add(document.activeElement);
  }
  expect(seen.size).toBe(3);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it('gives the focus back when it was opened by state and not by its own trigger', async () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Row</Button>
        <Drawer open={open} onOpenChange={setOpen} title="The row" />
      </>
    );
  }
  render(<Page />);
  const user = userEvent.setup();
  await user.tab();
  const row = document.activeElement;
  await user.keyboard('{Enter}');
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(row));
});

it('scrolls between a head and a foot that stay, and is never taller than the screen', () => {
  render(
    <Dialog defaultOpen title="Make a key" footer={<button>Make</button>}>
      <p>Rights</p>
    </Dialog>,
  );
  const body = document.querySelector('[data-dialog=body]')!;
  expect(body.className).toContain('overflow-y-auto');
  expect(body.textContent).toBe('Rights');
  expect(body.contains(screen.getByRole('button', { name: 'Make' }))).toBe(false);
  expect(body.contains(screen.getByRole('heading'))).toBe(false);
  expect(screen.getByRole('dialog').className).toContain('max-h-full');
});

it('puts Cancel before the main action when it has a word for it, and it closes', async () => {
  render(
    <Dialog
      defaultOpen
      title="Make a key"
      labels={{ cancel: 'Cancel' }}
      footer={<button>Make</button>}
    />,
  );
  const foot = document.querySelector('[data-dialog=foot]')!;
  expect([...foot.querySelectorAll('button')].map((one) => one.textContent)).toEqual([
    'Cancel',
    'Make',
  ]);
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('asks before Escape or the close button throws typed text away', async () => {
  const user = userEvent.setup();
  const changed = vi.fn();
  render(
    <DialogWords value={{ text: 'Not saved.', stay: 'Stay', leave: 'Leave' }}>
      <Dialog open onOpenChange={changed} title="New">
        <input aria-label="Name" />
      </Dialog>
    </DialogWords>,
  );
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'x');
  await user.keyboard('{Escape}');
  screen.getByText('Not saved.');
  await user.click(screen.getByRole('button', { name: 'Stay' }));
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(changed).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Leave' }));
  expect(changed).toHaveBeenCalledWith(false);
});

it('asks before a Cancel throws typed text away, also one that the page owns', async () => {
  const closed = vi.fn();
  function Page() {
    const [open, setOpen] = useState(true);
    const close = () => {
      closed();
      setOpen(false);
    };
    return (
      <DialogWords value={{ text: 'Leave it?', stay: 'Stay', leave: 'Leave' }}>
        <Dialog open={open} onOpenChange={close} title="Invite">
          <Input aria-label="Name" />
          <Button data-cancel onClick={close}>
            Cancel
          </Button>
        </Dialog>
      </DialogWords>
    );
  }
  render(<Page />);
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox'), 'Ada');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('alert').textContent).toContain('Leave it?');
  expect(closed).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Leave' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
