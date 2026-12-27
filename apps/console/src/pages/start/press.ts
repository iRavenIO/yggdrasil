import type { KeyboardEvent, MouseEvent } from 'react';

/**
 * For a button whose press costs money or makes a key: one action of the member is one press. A held
 * Enter repeats its click, and a double click has a second one; neither counts.
 */
export const ownPress = (act: () => void) => ({
  onKeyDown: (event: KeyboardEvent) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  },
  onClick: (event: MouseEvent) => {
    if (event.detail < 2) act();
  },
});
