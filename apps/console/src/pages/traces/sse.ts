// Reads a stream of server-sent events that arrives in pieces cut anywhere. A line or an event that
// does not end is given up at a bound, so that the memory of the tab stays bounded.

export const MAX_EVENT = 65_536;

export function sseParser(
  onEvent: (event: string, data: string) => void,
  onComment: () => void = () => {},
) {
  let line = '';
  let overlong = false;
  let event = '';
  let data: string[] = [];
  let size = 0;
  // Something of the event was dropped: the whole event is.
  let spoiled = false;
  const reset = () => {
    event = '';
    data = [];
    size = 0;
    spoiled = false;
  };
  const take = (raw: string) => {
    const text = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (text === '') {
      if (data.length && !spoiled) onEvent(event || 'message', data.join('\n'));
      reset();
      return;
    }
    if (text.startsWith(':')) return onComment();
    const colon = text.indexOf(':');
    const field = colon < 0 ? text : text.slice(0, colon);
    const value = colon < 0 ? '' : text.slice(colon + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') {
      size += value.length + 1;
      if (size > MAX_EVENT) {
        spoiled = true;
        data = [];
      }
      if (!spoiled) data.push(value);
    }
  };
  return (chunk: string) => {
    let from = 0;
    for (;;) {
      const end = chunk.indexOf('\n', from);
      const piece = chunk.slice(from, end < 0 ? chunk.length : end);
      if (!overlong) {
        if (line.length + piece.length > MAX_EVENT) {
          overlong = true;
          spoiled = true;
          line = '';
        } else line += piece;
      }
      if (end < 0) return;
      // The end of a line that was given up is not the end of the event.
      if (overlong) overlong = false;
      else take(line);
      line = '';
      from = end + 1;
    }
  };
}
