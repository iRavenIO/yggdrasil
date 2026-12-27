import { useState } from 'react';

/** State that the parent may hold (value) or leave to the component (defaultValue). */
export function useControllable<T>(
  value: T | undefined,
  initial: T,
  onChange?: (next: T) => void,
): [T, (next: T) => void] {
  const [own, setOwn] = useState(initial);
  return [
    value === undefined ? own : value,
    (next: T) => {
      setOwn(next);
      onChange?.(next);
    },
  ];
}
