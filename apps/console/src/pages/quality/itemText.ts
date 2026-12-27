// What a person types or gives as a file, as items of a dataset.
import { objectOf } from './promptText';

/** What a text holds: a JSON object or list, else the text itself. */
export function valueOf(text: string): unknown {
  const typed = text.trim();
  if (!/^[[{]/.test(typed)) return typed;
  try {
    return JSON.parse(typed);
  } catch {
    return typed;
  }
}

const isInput = (value: unknown) =>
  (typeof value === 'string' && value !== '') || (typeof value === 'object' && value !== null);

/** The items of a file of lines, or the number of the first line that is none. */
export function linesOf(text: string): { items: object[]; wrong?: number } {
  const items: object[] = [];
  for (const [index, line] of text.split('\n').entries()) {
    if (!line.trim()) continue;
    const one = objectOf(line);
    if (!one || !('input' in one) || !isInput(one.input)) return { items, wrong: index + 1 };
    items.push(one);
  }
  return { items };
}
