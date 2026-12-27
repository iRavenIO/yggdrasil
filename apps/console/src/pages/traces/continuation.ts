// Which turns of a call are new. A program sends the whole history again with each call.
import { parseConversation, signature } from '@iraven/odin-ui';

export interface Said {
  door: string;
  input: string;
  output: string;
}

export interface Placed {
  /** So many turns at the start of the input stand above already. */
  from: number;
  /** The input does not continue what was shown: it is shown whole. */
  starts: boolean;
  /** What is shown once this call is. */
  history: (string | undefined)[];
}

export function place(history: Placed['history'], said: Said): Placed {
  const input = parseConversation(said.door, said.input, '').map(signature);
  const output = parseConversation(said.door, '', said.output).map(signature);
  const continues =
    history.length <= input.length &&
    history.every((turn, index) => turn !== undefined && turn === input[index]);
  return {
    from: continues ? history.length : 0,
    starts: !continues,
    history: [...input, ...output],
  };
}
