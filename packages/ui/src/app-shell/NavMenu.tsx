import { say } from '../say';
import { useEffect, useState, type ReactNode, type ReactElement } from 'react';
import { Button } from '../button/Button';
import { Drawer } from '../drawer/Drawer';

export interface NavMenuProps {
  /** The navigation, the same as the shell's sidebar. */
  children: ReactNode;
  labels?: { button?: string; close?: string };
  /** A button of its own in place of the usual one. */
  trigger?: ReactElement;
}

/**
 * The navigation below the width at which AppShell hides its sidebar: a button for the top bar that
 * opens it over the page. A choice closes it, and so does a window that becomes wide.
 */
export function NavMenu({ children, labels, trigger }: NavMenuProps) {
  const [open, setOpen] = useState(false);
  const word = labels?.button ?? say('Pages');

  useEffect(() => {
    const wide = window.matchMedia?.('(min-width: 47.5rem)');
    const close = () => wide?.matches && setOpen(false);
    wide?.addEventListener('change', close);
    return () => wide?.removeEventListener('change', close);
  }, []);

  return (
    <div className="md:hidden">
      <Drawer
        side="start"
        title={word}
        open={open}
        onOpenChange={setOpen}
        trigger={trigger ?? <Button variant="secondary">{word}</Button>}
        labels={{ close: labels?.close ?? say('Close') }}
      >
        <div
          // The sheet is the ground of the places here.
          className="[&>div]:bg-transparent [&>div]:p-0"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('a')) setOpen(false);
          }}
        >
          {children}
        </div>
      </Drawer>
    </div>
  );
}
