import { Modal, type DialogProps } from '../dialog/Dialog';

export interface DrawerProps extends DialogProps {
  side?: 'start' | 'end';
}

/** A dialog at the side of the screen, for a row of a table. */
export function Drawer({ side = 'end', ...rest }: DrawerProps) {
  return <Modal {...rest} placement={side} />;
}
