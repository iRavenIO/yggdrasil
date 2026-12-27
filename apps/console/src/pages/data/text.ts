// The text of a file: read in bounded parts, and never shown as something it is not.
import { ApiError } from '../../api/client';
import { readBytes } from '../../api/hooks/muninn';

/** The most of a file that is shown, and the longest note that is edited. */
export const mostText = 262_144;

export interface Read {
  version: number;
  /** Not there when the bytes are not UTF-8. */
  text?: string;
  /** False: only the beginning was read. */
  whole: boolean;
}

/** `size` is what the server said of this version; without it the answer itself says. */
export async function readText(
  space: string,
  file: { id: string; version: number; size?: number },
  signal?: AbortSignal,
): Promise<Read> {
  const { version, size } = file;
  // An empty file has nothing to look at, so no look is asked for and none is recorded.
  if (size === 0) return { version, text: '', whole: true };
  let bytes: Blob;
  try {
    bytes = await readBytes(space, file, signal, mostText);
  } catch (error) {
    // The range of an empty file cannot be answered.
    if (size === undefined && error instanceof ApiError && error.status === 416)
      return { version, text: '', whole: true };
    throw error;
  }
  const whole = bytes.size < mostText || size === mostText;
  try {
    // The mark at the beginning stays, so that a save does not drop it. A character that the end
    // of the part cuts in two is left out.
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      await bytes.arrayBuffer(),
      { stream: !whole },
    );
    return { version, text, whole };
  } catch {
    return { version, whole };
  }
}

/** How the lines of a text end, or nothing when that is mixed: the editor would change it. */
export function lineEnds(text: string): '\n' | '\r\n' | undefined {
  const all = (sign: RegExp) => text.match(sign)?.length ?? 0;
  const both = all(/\r\n/g);
  if (all(/\r/g) !== both) return undefined;
  if (both === 0) return '\n';
  return both === all(/\n/g) ? '\r\n' : undefined;
}
