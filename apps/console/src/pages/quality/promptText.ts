// What a prompt is made of: its variables, its text as lines, and the difference of two texts.
import type { PromptBody } from '../../api/hooks/quality';

export const textOf = (body: PromptBody) =>
  typeof body === 'string' ? body : body.map((one) => `[${one.role}]\n${one.content}`).join('\n\n');

/** The variables as the server finds them: each distinct {{name}}, in the order of the text. */
export function variablesOf(body: PromptBody): string[] {
  const texts = typeof body === 'string' ? [body] : body.map((one) => one.content);
  return [
    ...new Set(
      texts.flatMap((text) =>
        [...text.matchAll(/\{\{([a-z][a-z0-9_]{0,31})\}\}/g)].map((found) => found[1] ?? ''),
      ),
    ),
  ];
}

export interface Line {
  of: 'both' | 'a' | 'b';
  text: string;
}
/** Beyond this many pairs of lines the texts stand one after the other: the tab must not hang. */
const PAIRS = 1_000_000;

/** The lines of two texts, with those that only one of them has. */
export function difference(a: string, b: string): Line[] {
  const left = a.split('\n');
  const right = b.split('\n');
  const only = (of: 'a' | 'b', lines: string[]) => lines.map((text): Line => ({ of, text }));
  if (left.length * right.length > PAIRS) return [...only('a', left), ...only('b', right)];
  const wide = right.length + 1;
  // The longest run of common lines from each pair of places to the end.
  const common = new Uint32Array((left.length + 1) * wide);
  const at = (i: number, j: number) => common[i * wide + j] ?? 0;
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      common[i * wide + j] =
        left[i] === right[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const lines: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      lines.push({ of: 'both', text: left[i] ?? '' });
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) lines.push({ of: 'a', text: left[i++] ?? '' });
    else lines.push({ of: 'b', text: right[j++] ?? '' });
  }
  return [...lines, ...only('a', left.slice(i)), ...only('b', right.slice(j))];
}

export const labelName = (label: string) =>
  /^[a-z0-9-]{1,32}$/.test(label) && label !== 'latest' && !/^v\d+$/.test(label);

/** An object in a text, or nothing when it is none. */
export function objectOf(text: string): object | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
