// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { Conversation } from './Conversation';
import { chat, messages, picture, responses } from './fixtures/doors';
import { parseConversation } from './parse';

const ticket = () => Promise.resolve({ url: '/nothing' });
const show = (input: string, output: string, door = 'openai_chat') =>
  render(<Conversation door={door} input={input} output={output} ticket={ticket} />);
const all = (door: string, input: string, output: string) =>
  parseConversation(door, input, output).flatMap((turn) => turn.parts);

describe.each([chat, messages, responses])('$door', ({ door, input, output, stream }) => {
  test('turns by role, a picture, a tool call and its result', () => {
    const turns = parseConversation(door, input, output);
    expect(turns[0]).toEqual({
      role: 'system',
      parts: [{ type: 'text', text: 'Answer briefly.' }],
    });
    const parts = turns.flatMap((turn) => turn.parts);
    expect(parts).toContainEqual({ type: 'media', reference: picture });
    expect(parts).toContainEqual(expect.objectContaining({ type: 'call', name: 'look' }));
    expect(parts).toContainEqual(
      expect.objectContaining({ type: 'result', parts: [{ type: 'text', text: 'a red kite' }] }),
    );
    expect(turns.at(-1)).toEqual({
      role: 'assistant',
      parts: [{ type: 'text', text: 'A red kite.' }],
    });
    expect(parts.some((part) => part.type === 'json')).toBe(false);
  });

  test('a stream is folded into one answer', () => {
    expect(parseConversation(door, '', stream)).toEqual([
      {
        role: 'assistant',
        parts: [
          { type: 'text', text: 'A red kite.' },
          { type: 'call', id: 'call_2', name: 'save', args: '{"as":"kite"}' },
        ],
      },
    ]);
  });
});

test('what cannot be read is shown as JSON and never dropped', () => {
  show('{"input":["first","second"]}', 'plain words', 'embeddings');
  const shown = screen.getAllByRole('group').map((one) => one.textContent);
  expect(shown[0]).toContain('"second"');
  expect(shown[1]).toBe('plain words');
});

test('a part of an unknown type and a broken stream are kept', () => {
  const odd = { messages: [{ role: 'user', content: [{ type: 'hologram', beam: 7 }] }] };
  show(JSON.stringify(odd), 'data: not json\n\n');
  const shown = screen.getAllByRole('group').map((one) => one.textContent);
  expect(shown[0]).toContain('hologram');
  expect(shown[1]).toContain('data: not json');
});

test('text is text: no element is made from it', () => {
  const bad = '<img src="https://evil.example/x" onerror="alert(1)"><script>x()</script>';
  show(JSON.stringify({ messages: [{ role: 'user', content: bad }] }), '');
  expect(screen.getByText(bad)).toBeTruthy();
  expect(document.querySelector('img, script')).toBeNull();
});

test('only an address of the web is a link, and no picture is loaded by itself', () => {
  const addresses = [
    'https://example.com/cat.png',
    'javascript:alert(1)',
    'vbscript:x',
    '//evil.example/x.png',
    '/saga/v1/media/x',
    'file:///etc/passwd',
  ];
  const content = addresses.map((url) => ({ type: 'image_url', image_url: { url } }));
  show(JSON.stringify({ messages: [{ role: 'user', content }] }), '');
  const links = screen.getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['https://example.com/cat.png']);
  expect(links[0]!.getAttribute('rel')).toBe('noopener noreferrer');
  expect(links[0]!.getAttribute('target')).toBe('_blank');
  for (const address of addresses) expect(screen.getByText(address)).toBeTruthy();
  expect(document.querySelector('img, video, audio, iframe, object')).toBeNull();
});

test('a file held in the body as data is named and not shown', () => {
  const content = [{ type: 'image_url', image_url: { url: 'data:text/html;base64,PHNjcmlwdD4=' } }];
  show(JSON.stringify({ messages: [{ role: 'user', content }] }), '');
  expect(screen.getByText(/held inside the body.*text\/html/)).toBeTruthy();
  expect(document.querySelector('img')).toBeNull();
});

test('the switch shows the raw JSON', () => {
  show(chat.input, chat.output);
  expect(screen.queryByRole('group', { name: 'Input' })).toBeNull();
  fireEvent.click(screen.getByRole('switch', { name: 'Raw JSON' }));
  expect(screen.getByRole('group', { name: 'Input' }).textContent).toContain('"tool_call_id"');
});

test('hostile sizes end: many turns, many parts, long texts, deep values, odd indexes', () => {
  const messages = Array.from({ length: 5000 }, () => ({ role: 'user', content: 'x' }));
  const view = show(JSON.stringify({ messages }), '');
  expect(view.container.querySelectorAll('li').length).toBe(200);
  view.unmount();
  const long = 'y'.repeat(100_000);
  show(JSON.stringify({ messages: [{ role: 'user', content: long }] }), '');
  expect(document.body.textContent!.length).toBeLessThan(25_000);
  const deep = `{"messages":[{"role":"user","content":[{"type":"z","a":${'['.repeat(50_000)}${']'.repeat(50_000)}}]}]}`;
  expect(() => all('openai_chat', deep, '')).not.toThrow();
  const odd = { index: '__proto__', function: { name: 'n', arguments: '{}' } };
  const stream = `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [odd] } }] })}\n\n`;
  expect(all('openai_chat', '', stream)).toHaveLength(1);
  const inner = { type: 'tool_result', content: [] as unknown[] };
  inner.content.push({ type: 'tool_result', content: [] });
  const nested = JSON.stringify({ messages: [{ role: 'user', content: [inner] }] });
  expect(all('anthropic_messages', nested, '')[0]).toMatchObject({ parts: [{ type: 'json' }] });
  expect(all('__proto__', '{"a":1}', '')).toEqual([{ type: 'json', value: '{"a":1}' }]);
});
