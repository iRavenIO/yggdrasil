// Writes JSON for reading. A trace holds whatever a caller sent, so the work is bounded: no
// recursion, a limit on what is parsed, on depth and on what is written.

export const MAX_PARSE = 2_000_000;
export const MAX_SHOWN = 100_000;
export const MAX_DEPTH = 40;

export function parseJson(text: string): { value: unknown } | undefined {
  if (text.length > MAX_PARSE) return undefined;
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return undefined;
  }
}

export interface Formatted {
  text: string;
  /** Something was left out. */
  cut: boolean;
}

type Frame = { entries: [string | undefined, unknown][]; next: number; close: string };

export function format(value: unknown, limit = MAX_SHOWN): Formatted {
  const out: string[] = [];
  const stack: Frame[] = [];
  let size = 0;
  let cut = false;
  const write = (text: string) => {
    out.push(text);
    size += text.length;
  };
  const scalar = (one: unknown) => {
    if (typeof one === 'string' && one.length > limit - size) {
      cut = true;
      return JSON.stringify(one.slice(0, Math.max(0, limit - size)));
    }
    return JSON.stringify(one) ?? 'null';
  };
  const open = (one: unknown) => {
    if (typeof one !== 'object' || one === null) return write(scalar(one));
    const list = Array.isArray(one);
    if (stack.length >= MAX_DEPTH) {
      cut = true;
      return write(list ? '[...]' : '{...}');
    }
    const entries: Frame['entries'] = list
      ? one.map((item) => [undefined, item])
      : Object.entries(one);
    if (entries.length === 0) return write(list ? '[]' : '{}');
    write(list ? '[' : '{');
    stack.push({ entries, next: 0, close: list ? ']' : '}' });
  };
  open(value);
  while (stack.length > 0) {
    if (size >= limit) {
      cut = true;
      break;
    }
    const frame = stack[stack.length - 1]!;
    const indent = '  '.repeat(stack.length);
    if (frame.next >= frame.entries.length) {
      stack.pop();
      write(`\n${'  '.repeat(stack.length)}${frame.close}`);
      continue;
    }
    const [key, item] = frame.entries[frame.next]!;
    write(`${frame.next ? ',' : ''}\n${indent}`);
    frame.next += 1;
    if (key !== undefined) write(`${JSON.stringify(key.slice(0, 1000))}: `);
    open(item);
  }
  return { text: out.join(''), cut };
}
