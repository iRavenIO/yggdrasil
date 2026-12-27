// What the playground sends, and what a page hands to it. A prompt stays in the memory of the tab:
// it is in no address and in no store of the browser.
export const roles = ['system', 'user', 'assistant'] as const;
export type Role = (typeof roles)[number];
export interface Message {
  role: Role;
  content: string;
}

export interface Handed {
  messages: Message[];
  /** The name that was called, where it is known. */
  name?: string;
  left?: LeftOut[];
}

let handed: Handed | undefined;
/** Kept for the playground that opens next. */
export const hand = (what: Handed) => void (handed = what);
export const handedOver = () => handed;
export const taken = () => void (handed = undefined);

const record = (value: unknown): Record<string, unknown> =>
  Object.fromEntries(typeof value === 'object' && value !== null ? Object.entries(value) : []);

/** Whether a kept call holds `messages`, which says what it is by itself. */
export function hasMessages(input: string | undefined): boolean {
  try {
    return Array.isArray(record(JSON.parse(input ?? ''))['messages']);
  } catch {
    return false;
  }
}

/** What of a call the playground cannot take, in the order it is named. */
export const leftOuts = ['picture', 'toolCall', 'toolResult', 'tools', 'other'] as const;
export type LeftOut = (typeof leftOuts)[number];

const texts = ['text', 'input_text', 'output_text'];
const partKinds: Record<string, LeftOut> = {
  tool_use: 'toolCall',
  function_call: 'toolCall',
  tool_result: 'toolResult',
  function_call_output: 'toolResult',
};

/** The text of a content that is a string or a list of parts; the other parts are noted. */
function textOf(content: unknown, left: Set<LeftOut>): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .flatMap((part) => {
      const { type, text } = record(part);
      if (typeof text === 'string' && (type === undefined || texts.includes(String(type)))) {
        return [text];
      }
      left.add(partKinds[String(type)] ?? 'picture');
      return [];
    })
    .join('\n');
}

/**
 * The messages of a call as it was kept, in the form of OpenAI chat completions, of Anthropic or of
 * OpenAI responses, and what of it was left out. A text `input` is a call only through the Responses
 * door: an embedding and a tool have one too.
 */
export function messagesOf(
  input: string | undefined,
  door?: string,
): { messages: Message[]; left: LeftOut[] } {
  let body: Record<string, unknown>;
  try {
    body = record(JSON.parse(input ?? ''));
  } catch {
    return { messages: [], left: [] };
  }
  const left = new Set<LeftOut>();
  const given = body['messages'] ?? (door === 'openai_responses' ? body['input'] : undefined);
  const list =
    typeof given === 'string'
      ? [{ role: 'user', content: given }]
      : Array.isArray(given)
        ? given
        : [];
  if (Array.isArray(body['tools']) && body['tools'].length) left.add('tools');
  const messages = [
    {
      role: 'system',
      content: body['system'] ?? (door === 'openai_responses' ? body['instructions'] : undefined),
    },
    ...list,
  ].flatMap((one): Message[] => {
    const { role, content, type, tool_calls: calls } = record(one);
    const item = partKinds[String(type)];
    if (item) {
      left.add(item);
      return [];
    }
    if (Array.isArray(calls) && calls.length) left.add('toolCall');
    if (role === 'tool' || role === 'function') {
      left.add('toolResult');
      return [];
    }
    const known = roles.find((each) => each === (role === 'developer' ? 'system' : role));
    if (!known) {
      if (content !== undefined) left.add('other');
      return [];
    }
    const text = textOf(content, left);
    return text ? [{ role: known, content: text }] : [];
  });
  return { messages, left: leftOuts.filter((one) => left.has(one)) };
}

/** What was typed for a name: `constructor` is a name too, so only the object's own keys count. */
export const valueOf = (values: Record<string, string>, name: string) =>
  Object.hasOwn(values, name) ? (values[name] ?? '') : '';

/** The messages with each `{{name}}` that has a field filled in, in one pass, as the libraries do. */
export const filled = (messages: Message[], names: string[], values: Record<string, string>) =>
  messages.map(({ role, content }) => ({
    role,
    content: content.replace(/\{\{([a-z][a-z0-9_]{0,31})\}\}/g, (whole, name: string) =>
      names.includes(name) ? valueOf(values, name) : whole,
    ),
  }));
