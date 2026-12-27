// Reads the body of a model door into turns. Everything here comes
// from a caller or a model: nothing is trusted, nothing recurses, and what cannot be read is handed
// on as JSON and never dropped.
import { format, parseJson } from '../json-view/format';
import { readReference } from '../media-view/reference';

export type Part =
  | { type: 'text' | 'thinking' | 'refusal'; text: string }
  | { type: 'media'; reference: string }
  | { type: 'address'; address: string }
  | { type: 'inline'; media: string }
  | { type: 'call'; id: string; name: string; args: unknown }
  | { type: 'result'; id: string; parts: Part[]; error: boolean }
  | { type: 'json'; value: unknown };

export interface Turn {
  role: string;
  parts: Part[];
}

type Obj = Record<string, unknown>;

const object = (value: unknown): Obj | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Obj) : undefined;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A picture, sound or file by its address: kept, held in the body, or somewhere outside. */
function addressed(value: string): Part {
  if (readReference(value)) return { type: 'media', reference: value };
  if (value.startsWith('data:'))
    return { type: 'inline', media: value.slice(5, 80).split(/[;,]/)[0]! };
  return { type: 'address', address: value };
}

const words = (value: string): Part =>
  readReference(value) ? { type: 'media', reference: value } : { type: 'text', text: value };

/** One part of the content of a message, in any of the three formats. */
function block(value: unknown): Part {
  const one = object(value);
  const unknown: Part = { type: 'json', value };
  if (!one) return typeof value === 'string' ? words(value) : unknown;
  switch (one.type) {
    case 'text':
    case 'input_text':
    case 'output_text':
    case 'summary_text':
      return typeof one.text === 'string' ? words(one.text) : unknown;
    case 'refusal':
      return { type: 'refusal', text: text(one.refusal) };
    case 'thinking':
      return { type: 'thinking', text: text(one.thinking) };
    case 'image_url':
    case 'input_image': {
      const url = text(object(one.image_url)?.url) || text(one.image_url);
      return url ? addressed(url) : unknown;
    }
    case 'input_audio': {
      const data = text(object(one.input_audio)?.data);
      if (readReference(data) || data.startsWith('data:')) return addressed(data);
      return data ? { type: 'inline', media: 'audio' } : unknown;
    }
    case 'file':
    case 'input_file': {
      const file = object(one.file) ?? one;
      const url = text(file.file_data) || text(file.file_url);
      return url ? addressed(url) : unknown;
    }
    case 'image':
    case 'document': {
      const source = object(one.source);
      if (source?.type === 'url' && text(source.url)) return addressed(text(source.url));
      if (source?.type === 'base64') {
        const data = text(source.data);
        if (readReference(data) || data.startsWith('data:')) return addressed(data);
        return { type: 'inline', media: text(source.media_type).slice(0, 80) };
      }
      return unknown;
    }
    case 'tool_use':
    case 'server_tool_use':
      return { type: 'call', id: text(one.id), name: text(one.name), args: one.input };
    case 'tool_result': {
      const inner = typeof one.content === 'string' ? [one.content] : list(one.content);
      // A result inside a result is not read further.
      const parts = inner.map((item): Part =>
        object(item)?.type === 'tool_result' ? { type: 'json', value: item } : block(item),
      );
      return { type: 'result', id: text(one.tool_use_id), parts, error: one.is_error === true };
    }
    default:
      return unknown;
  }
}

function content(value: unknown): Part[] {
  if (value === undefined || value === null || value === '') return [];
  if (typeof value === 'string') return [words(value)];
  return Array.isArray(value) ? value.map(block) : [{ type: 'json', value }];
}

/** A message of the chat or the messages format. */
function message(value: unknown): Turn {
  const one = object(value);
  if (!one || typeof one.role !== 'string') return { role: '', parts: [{ type: 'json', value }] };
  if (one.role === 'tool' || one.role === 'function') {
    const parts = content(one.content);
    return {
      role: 'tool',
      parts: [{ type: 'result', id: text(one.tool_call_id), parts, error: false }],
    };
  }
  const parts = content(one.content);
  if (typeof one.refusal === 'string') parts.push({ type: 'refusal', text: one.refusal });
  const audio = text(object(one.audio)?.data);
  if (readReference(audio)) parts.push({ type: 'media', reference: audio });
  const calls = list(one.tool_calls);
  if (one.function_call) calls.push({ function: one.function_call });
  for (const call of calls) {
    const fn = object(object(call)?.function);
    parts.push(
      fn
        ? { type: 'call', id: text(object(call)?.id), name: text(fn.name), args: fn.arguments }
        : { type: 'json', value: call },
    );
  }
  return { role: one.role, parts };
}

/** One item of the responses format. */
function item(value: unknown): Turn {
  const one = object(value);
  if (one?.type === 'function_call') {
    const call: Part = {
      type: 'call',
      id: text(one.call_id),
      name: text(one.name),
      args: one.arguments,
    };
    return { role: 'assistant', parts: [call] };
  }
  if (one?.type === 'function_call_output') {
    const parts = content(one.output);
    return {
      role: 'tool',
      parts: [{ type: 'result', id: text(one.call_id), parts, error: false }],
    };
  }
  if (one?.type === 'reasoning') {
    const said = list(one.summary)
      .map((s) => text(object(s)?.text))
      .join('\n');
    return {
      role: 'assistant',
      parts: [said ? { type: 'thinking', text: said } : { type: 'json', value }],
    };
  }
  if (one && typeof one.role === 'string') return message(one);
  return { role: '', parts: [{ type: 'json', value }] };
}

/** The data of the events of a stream. */
function events(stream: string): Obj[] {
  const out: Obj[] = [];
  for (const line of stream.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const parsed = object(parseJson(line.slice(5).trim())?.value);
    if (parsed) out.push(parsed);
  }
  return out;
}

const call = (id: string, name: string, args: string[]): Part => ({
  type: 'call',
  id,
  name,
  args: args.join(''),
});

function foldChat(all: Obj[]): Turn[] {
  const said: string[] = [];
  const refused: string[] = [];
  const calls = new Map<unknown, { id: string; name: string; args: string[] }>();
  const rest: Part[] = [];
  for (const event of all) {
    if (event.error) rest.push({ type: 'json', value: event });
    // The first choice is the answer; others are seen in the raw JSON.
    const choice = list(event.choices)
      .map(object)
      .find((c) => (c?.index ?? 0) === 0);
    const delta = object(choice?.delta);
    if (!delta) continue;
    said.push(text(delta.content));
    refused.push(text(delta.refusal));
    for (const value of list(delta.tool_calls)) {
      const piece = object(value);
      if (!piece) continue;
      let at = calls.get(piece.index);
      if (!at) calls.set(piece.index, (at = { id: '', name: '', args: [] }));
      at.id ||= text(piece.id);
      at.name ||= text(object(piece.function)?.name);
      at.args.push(text(object(piece.function)?.arguments));
    }
  }
  const parts = content(said.join(''));
  if (refused.join('')) parts.push({ type: 'refusal', text: refused.join('') });
  for (const one of calls.values()) parts.push(call(one.id, one.name, one.args));
  parts.push(...rest);
  return parts.length ? [{ role: 'assistant', parts }] : [];
}

function foldMessages(all: Obj[]): Turn[] {
  const blocks = new Map<unknown, { start: Obj; pieces: string[] }>();
  const rest: Part[] = [];
  for (const event of all) {
    if (event.type === 'error') rest.push({ type: 'json', value: event });
    if (event.type === 'content_block_start') {
      blocks.set(event.index, { start: object(event.content_block) ?? {}, pieces: [] });
    }
    if (event.type === 'content_block_delta') {
      const delta = object(event.delta);
      blocks
        .get(event.index)
        ?.pieces.push(text(delta?.text) || text(delta?.partial_json) || text(delta?.thinking));
    }
  }
  const parts = [...blocks.values()].map(({ start, pieces }): Part => {
    const joined = pieces.join('');
    if (start.type === 'text') return { type: 'text', text: text(start.text) + joined };
    if (start.type === 'thinking') return { type: 'thinking', text: text(start.thinking) + joined };
    if (start.type === 'tool_use' || start.type === 'server_tool_use') {
      return {
        type: 'call',
        id: text(start.id),
        name: text(start.name),
        args: joined || start.input,
      };
    }
    return block(start);
  });
  parts.push(...rest);
  return parts.length ? [{ role: 'assistant', parts }] : [];
}

function foldResponses(all: Obj[]): Turn[] {
  const items = new Map<unknown, { item: Obj; text: string[]; args: string[] }>();
  const rest: Turn[] = [];
  const at = (index: unknown) => {
    let one = items.get(index);
    if (!one) items.set(index, (one = { item: {}, text: [], args: [] }));
    return one;
  };
  for (const event of all) {
    const type = text(event.type);
    if (type === 'response.completed' || type === 'response.incomplete') {
      const output = list(object(event.response)?.output);
      if (output.length) return output.map(item);
    }
    if (type === 'error' || type === 'response.failed') {
      rest.push({ role: '', parts: [{ type: 'json', value: event }] });
    }
    if (type === 'response.output_item.added' || type === 'response.output_item.done') {
      at(event.output_index).item = object(event.item) ?? {};
    }
    if (type === 'response.output_text.delta') at(event.output_index).text.push(text(event.delta));
    if (type === 'response.function_call_arguments.delta') {
      at(event.output_index).args.push(text(event.delta));
    }
  }
  const turns = [...items.values()].map((one): Turn => {
    if (one.item.type === 'function_call') {
      const args = one.args.length ? one.args : [text(one.item.arguments)];
      return {
        role: 'assistant',
        parts: [call(text(one.item.call_id), text(one.item.name), args)],
      };
    }
    if (one.text.length) return { role: 'assistant', parts: content(one.text.join('')) };
    return item(one.item);
  });
  // One answer is one turn, as in the other formats.
  const one: Turn[] = [];
  for (const turn of turns) {
    const last = one.at(-1);
    if (last && last.role === turn.role) last.parts = [...last.parts, ...turn.parts];
    else one.push(turn);
  }
  return [...one, ...rest];
}

const system = (value: unknown): Turn[] => {
  const parts = content(value);
  return parts.length ? [{ role: 'system', parts }] : [];
};

type Read = (body: Obj) => Turn[] | undefined;
interface Door {
  input: Read;
  output: Read;
  fold: (all: Obj[]) => Turn[];
}

const doors = new Map<string, Door>([
  [
    'openai_chat',
    {
      input: (body) => (Array.isArray(body.messages) ? body.messages.map(message) : undefined),
      output: (body) =>
        Array.isArray(body.choices)
          ? body.choices.map((choice) => message(object(choice)?.message ?? choice))
          : undefined,
      fold: foldChat,
    },
  ],
  [
    'anthropic_messages',
    {
      input: (body) =>
        Array.isArray(body.messages)
          ? [...system(body.system), ...body.messages.map(message)]
          : undefined,
      output: (body) => (Array.isArray(body.content) ? [message(body)] : undefined),
      fold: foldMessages,
    },
  ],
  [
    'openai_responses',
    {
      input: (body) => {
        const said =
          typeof body.input === 'string' ? [{ role: 'user', content: body.input }] : body.input;
        return Array.isArray(said) ? [...system(body.instructions), ...said.map(item)] : undefined;
      },
      output: (body) => (Array.isArray(body.output) ? body.output.map(item) : undefined),
      fold: foldResponses,
    },
  ],
]);

function side(door: Door | undefined, name: 'input' | 'output', raw: string): Turn[] {
  if (!raw) return [];
  const whole = (part: Part): Turn[] => [{ role: name, parts: [part] }];
  // An answer that is one file is its reference and nothing else.
  if (readReference(raw)) return whole({ type: 'media', reference: raw });
  const fallback = () => whole({ type: 'json', value: raw });
  if (!door) return fallback();
  if (name === 'output' && /^(data|event):/.test(raw)) {
    const turns = door.fold(events(raw));
    return turns.length ? turns : fallback();
  }
  const body = object(parseJson(raw)?.value);
  const turns = body && door[name](body);
  return turns?.length ? turns : fallback();
}

export function parseConversation(door: string, input: string, output: string): Turn[] {
  const read = doors.get(door);
  return [...side(read, 'input', input), ...side(read, 'output', output)];
}

/**
 * A turn as one text, to tell whether two turns are the same. A turn too large or too deep to be
 * written whole has none, and is then the same as no other.
 */
export function signature(turn: Turn): string | undefined {
  const written = format(turn, 1_000_000);
  return written.cut ? undefined : written.text;
}
