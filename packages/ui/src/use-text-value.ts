import { useState } from 'react';

/**
 * The text of a field whose value is a number. The text is the member's own while it is typed;
 * it is written anew only when the value comes from outside.
 */
export function useTextValue(
  value: number | null | undefined,
  initial: number | null,
  format: (value: number) => string,
) {
  const write = (n: number | null) => (n === null ? '' : format(n));
  const start = value === undefined ? initial : value;
  const [state, setState] = useState({ text: write(start), value: start });
  let current = state;
  if (value !== undefined && !Object.is(value, state.value)) {
    current = { text: write(value), value };
    setState(current);
  }
  return [
    current.text,
    (text: string, next: number | null) => setState({ text, value: next }),
  ] as const;
}
