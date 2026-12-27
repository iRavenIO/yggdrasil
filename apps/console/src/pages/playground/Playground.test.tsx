// @vitest-environment jsdom
// The playground against fake streams.
import { focusManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { hand, messagesOf } from './draft';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

interface Call {
  headers: Headers;
  body: { model: string; messages: object[]; max_tokens?: number; stream: boolean };
  say: (words: string) => void;
  send: (data: string) => void;
  end: () => void;
  cut: () => void;
  ended: boolean;
}
let calls: Call[];
let refuse: ((model: string) => Response | undefined) | undefined;
let names: string[];

const door = () =>
  http.post(at('/huginn/v1/chat/completions'), async ({ request }) => {
    const body = (await request.json()) as Call['body'];
    const refused = refuse?.(body.model);
    if (refused) return refused;
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const call = { headers: request.headers, body, ended: false } as Call;
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        out = controller;
      },
      cancel: () => {
        call.ended = true;
      },
    });
    call.send = (data) => out.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
    call.say = (words) => call.send(JSON.stringify({ choices: [{ delta: { content: words } }] }));
    call.end = () => {
      call.send('[DONE]');
      out.close();
    };
    request.signal.addEventListener('abort', () => (call.ended = true));
    call.cut = () => out.close();
    calls.push(call);
    return new HttpResponse(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'odin-call-id': `cal_${calls.length}` },
    });
  });

const list = (name: string, rows: object[]) =>
  http.get(at(`/huginn/v1/admin/${name}`), () => json({ [name]: rows, next_cursor: null }));

beforeEach(() => {
  calls = [];
  refuse = undefined;
  names = ['fast', 'careful', 'cheap'];
  server.use(
    ...around(),
    door(),
    list('names', []),
    list('routes', []),
    list('prices', []),
    http.get(at('/huginn/v1/models'), () => json({ data: names.map((id) => ({ id })) })),
    list('models', [{ id: 'mdl_1', slug: 'small-one', enabled: true, policy: 'priority' }]),
    list('providers', [{ id: 'prv_1', name: 'near', driver: 'openai', base_url: 'https://x' }]),
    http.get(at('/saga/v1/admin/prompts'), () => json({ prompts: [] })),
    http.get(at('/huginn/v1/usage/calls'), () =>
      json({ rows: [{ call: 'cal_1', credits: 2500 }], next_cursor: null }),
    ),
    http.get(at('/saga/v1/traces/:id'), () => json({})),
  );
});
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});

type User = Awaited<ReturnType<typeof show>>['user'];
const column = (number: number) => screen.getByRole('region', { name: `Column ${number}` });
const pick = async (user: User, number: number, label: string, option: string) => {
  await user.click(within(column(number)).getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};
async function open(role = 'developer') {
  const view = await show(log, '/playground', role);
  await screen.findByRole('region', { name: 'Column 1' });
  return view;
}
const write = async (user: User, text: string) =>
  user.type(screen.getByRole('textbox', { name: 'Text of message 1' }), text);
const send = (user: User) => user.click(screen.getByRole('button', { name: 'Send' }));

async function three(user: User) {
  await user.click(screen.getByRole('button', { name: 'Add a column' }));
  await user.click(screen.getByRole('button', { name: 'Add a column' }));
  expect(screen.queryByRole('button', { name: 'Add a column' })).toBeNull();
  await pick(user, 2, 'Name', 'careful');
  await pick(user, 3, 'Name', 'cheap');
  await write(user, 'a secret wish');
  await send(user);
  await waitFor(() => expect(calls).toHaveLength(3));
}
const of = (name: string) => calls.find((one) => one.body.model === name)!;

describe('the playground', () => {
  test('three columns stream at once, and one that fails leaves the others', async () => {
    const { user } = await open();
    await three(user);
    of('fast').say('one ');
    of('careful').say('two ');
    of('cheap').say('three ');
    of('fast').say('more');
    await within(column(1)).findByText('one more');
    await within(column(2)).findByText('two');
    await within(column(3)).findByText('three');
    of('careful').send(JSON.stringify({ error: { code: 'upstream_error', message: 'no' } }));
    of('careful').end();
    await within(column(2)).findByRole('alert');
    expect(within(column(1)).getByText('Answering')).toBeTruthy();
    of('fast').end();
    of('cheap').end();
    await within(column(1)).findByText('Done');
    await within(column(3)).findByText('Done');
    expect(window.location.search).toBe('');
    await accessible();
  }, 30_000);

  test('each answer shows its cost, time and trace', async () => {
    const { user } = await open();
    await write(user, 'Hello');
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    calls[0]!.say('Hi');
    calls[0]!.end();
    await within(column(1)).findByText('Cost $0.0025');
    expect(within(column(1)).getByText(/^Took /)).toBeTruthy();
    const link = await within(column(1)).findByRole('link', { name: 'Open the trace' });
    expect(link.getAttribute('href')).toBe('/console/traces/cal_1');
  });

  test('a wish is sent only for a model or a provider that was chosen', async () => {
    const { user } = await open();
    await write(user, 'Hello');
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.headers.get('odin-model')).toBeNull();
    expect(calls[0]!.headers.get('odin-provider')).toBeNull();
    expect(calls[0]!.headers.get('authorization')).toMatch(/^Bearer /);
    expect(calls[0]!.body).not.toHaveProperty('max_tokens');
    calls[0]!.end();
    await within(column(1)).findByText('Done');
    await pick(user, 1, 'Model', 'small-one');
    await pick(user, 1, 'Provider', 'near');
    await user.type(within(column(1)).getByRole('spinbutton', { name: /Longest answer/ }), '50');
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]!.headers.get('odin-model')).toBe('small-one');
    expect(calls[1]!.headers.get('odin-provider')).toBe('near');
    expect(calls[1]!.body.max_tokens).toBe(50);
  });

  test('a column is stopped by itself', async () => {
    const { user } = await open();
    await three(user);
    of('careful').say('half');
    await within(column(2)).findByText('half');
    await user.click(within(column(2)).getByRole('button', { name: 'Stop' }));
    await within(column(2)).findByText('Stopped');
    await waitFor(() => expect(of('careful').ended).toBe(true));
    expect(of('fast').ended).toBe(false);
    expect(within(column(1)).getByText('Answering')).toBeTruthy();
    expect(within(column(2)).getByText('half')).toBeTruthy();
  }, 30_000);

  test('leaving the page ends every call', async () => {
    const { user } = await open();
    await three(user);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Traces',
      }),
    );
    // What was typed is asked about first, and the calls go on meanwhile.
    const leave = await screen.findByRole('button', { name: 'Leave and drop the change' });
    expect(calls.map((one) => one.ended)).toEqual([false, false, false]);
    await user.click(leave);
    await waitFor(() => expect(calls.map((one) => one.ended)).toEqual([true, true, true]));
  }, 30_000);

  test('a ceiling that refuses is said in words, and a stream that breaks off too', async () => {
    refuse = () => failure(429, 'ceiling_reached');
    const { user } = await open();
    await write(user, 'Hello');
    await send(user);
    await within(column(1)).findByText('A spending ceiling has no room for this call.');
    refuse = undefined;
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    calls[0]!.say('half');
    calls[0]!.cut();
    await within(column(1)).findByText('The answer broke off before it was complete.');
    expect(within(column(1)).getByText('half')).toBeTruthy();
  });

  test('a prompt version from its page is loaded and named with the call', async () => {
    const body = [{ role: 'user', content: 'Version two' }];
    server.use(
      http.get(at('/saga/v1/admin/prompts'), () =>
        json({ prompts: [{ name: 'greet', kind: 'chat', labels: {}, versions: 2 }] }),
      ),
      http.get(at('/saga/v1/admin/prompts/greet'), () =>
        json({ prompt: { name: 'greet' }, versions: [{ version: 2, body }] }),
      ),
    );
    const view = await show(log, '/playground?prompt=greet&version=2', 'developer');
    await screen.findByDisplayValue('Version two');
    await send(view.user);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.headers.get('odin-prompt')).toBe('greet@2');
  });

  test('each variable has a field, an empty one is said, and the filled text is sent', async () => {
    const body = [{ role: 'user', content: 'Say {{what}} to {{who}}, {{who}}. {{Not}}' }];
    server.use(
      http.get(at('/saga/v1/admin/prompts'), () =>
        json({ prompts: [{ name: 'greet', kind: 'chat', labels: {}, versions: 2 }] }),
      ),
      http.get(at('/saga/v1/admin/prompts/greet'), () =>
        json({ prompt: { name: 'greet' }, versions: [{ version: 2, body }] }),
      ),
    );
    const view = await show(log, '/playground?prompt=greet&version=2', 'developer');
    const what = await screen.findByRole('textbox', { name: 'Value of what' });
    await view.user.type(what, 'hi {{{{who}}');
    await send(view.user);
    await screen.findByText('Nothing was sent. These variables are empty: who');
    expect(calls).toHaveLength(0);
    await view.user.type(screen.getByRole('textbox', { name: 'Value of who' }), 'Ines');
    await send(view.user);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.headers.get('odin-prompt')).toBe('greet@2');
    expect(calls[0]!.body.messages).toEqual([
      { role: 'user', content: 'Say hi {{who}} to Ines, Ines. {{Not}}' },
    ]);
  });

  test('what a trace hands over fills the messages', async () => {
    const input = JSON.stringify({
      system: 'Be short.',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Why?' }] }],
    });
    hand({ ...messagesOf(input), name: 'cheap' });
    await open();
    expect(
      (screen.getByRole('textbox', { name: 'Text of message 2' }) as HTMLTextAreaElement).value,
    ).toBe('Why?');
    expect(within(column(1)).getByRole('combobox', { name: 'Name' }).textContent).toContain(
      'cheap',
    );
  });

  test('a member who may not choose the way of a call does not see the page', async () => {
    await show(log, '/playground', 'reader');
    await screen.findByText(/Developer/);
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    expect(calls).toEqual([]);
  });

  const version = (number: number, text: string) => ({
    version: number,
    body: [{ role: 'user', content: text }],
  });
  function prompts(versions: ReturnType<typeof version>[]) {
    server.use(
      http.get(at('/saga/v1/admin/prompts'), () =>
        json({ prompts: [{ name: 'greet', kind: 'chat', labels: {}, versions: 2 }] }),
      ),
      http.get(at('/saga/v1/admin/prompts/greet'), () =>
        json({ prompt: { name: 'greet' }, versions }),
      ),
    );
  }
  const text = () =>
    screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Text of message 1' });
  async function chosen(user: User) {
    await user.click(await screen.findByRole('combobox', { name: 'Load a prompt' }));
    await user.click(await screen.findByRole('option', { name: 'greet' }));
    await waitFor(() => expect(text().value).toBe('Version two'));
  }

  test('a newer version that arrives with the focus replaces nothing by itself', async () => {
    prompts([version(2, 'Version two')]);
    const { user } = await open();
    await chosen(user);
    await user.clear(text());
    await user.type(text(), 'my own words');
    prompts([version(3, 'Version three'), version(2, 'Version two')]);
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await screen.findByText('Version 3 is there now.');
    expect(text().value).toBe('my own words');
    await user.click(screen.getByRole('button', { name: 'Load version 3' }));
    await user.click(await screen.findByRole('button', { name: 'Keep my messages' }));
    expect(text().value).toBe('my own words');
    await user.click(screen.getByRole('button', { name: 'Load version 3' }));
    await user.click(await screen.findByRole('button', { name: 'Replace' }));
    expect(text().value).toBe('Version three');
    focusManager.setFocused(undefined);
  }, 30_000);

  test('a version that is not there is said, and nothing is loaded', async () => {
    prompts([version(2, 'Version two')]);
    await show(log, '/playground?prompt=greet&version=9', 'developer');
    await screen.findByText('Version 9 is not there.');
    expect(text().value).toBe('');
    expect(screen.getByRole('button', { name: 'Load version 2' })).toBeTruthy();
  });

  test('the prompt is named only while the messages are those of its version', async () => {
    prompts([version(2, 'Version two')]);
    const { user } = await open();
    await chosen(user);
    screen.getByText('Calls are recorded as greet@2.');
    await user.type(text(), ' changed');
    screen.getByText(/calls are not recorded as greet@2/);
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.headers.get('odin-prompt')).toBeNull();
  }, 30_000);

  test.each([
    ['length', "The limit of the answer's length was reached."],
    ['content_filter', 'The provider withheld the answer, or a part of it.'],
  ])('an answer that ends by %s says so', async (reason, words) => {
    const { user } = await open();
    await write(user, 'Hello');
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    calls[0]!.send(JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] }));
    calls[0]!.end();
    await within(column(1)).findByText(words);
  });

  test('the limit has the name that the routes of the call ask for', async () => {
    server.use(
      list('providers', [
        {
          id: 'prv_1',
          name: 'near',
          driver: 'openai',
          base_url: 'https://api.openai.com/v1',
          enabled: true,
        },
      ]),
      list('names', [
        {
          id: 'nam_1',
          name: 'fast',
          policy: 'priority',
          visible_to: 'all',
          enabled: true,
          models: [{ model: 'mdl_1', priority: 0, weight: 1 }],
        },
      ]),
      list('models', [
        {
          id: 'mdl_1',
          slug: 'small-one',
          enabled: true,
          policy: 'priority',
          retries: 0,
          doors: ['openai_chat'],
        },
      ]),
      list('routes', [
        {
          id: 'rte_1',
          model_id: 'mdl_1',
          provider_id: 'prv_1',
          upstream_model: 'up',
          priority: 0,
          weight: 1,
          enabled: true,
        },
      ]),
      list(
        'prices',
        ['input_token', 'output_token'].map((unit) => ({
          id: unit,
          provider_id: 'prv_1',
          upstream_model: 'up',
          unit,
          credits: 1,
          per: 1,
          tier_from: 0,
          valid_from: '2026-01-01T00:00:00Z',
        })),
      ),
    );
    const { user } = await open();
    await write(user, 'Hello');
    await user.type(within(column(1)).getByRole('spinbutton', { name: /Longest answer/ }), '50');
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled).toBe(false),
    );
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toMatchObject({ max_completion_tokens: 50 });
  }, 30_000);

  test('a cost that cannot be read is said, and can be read again', async () => {
    server.use(http.get(at('/huginn/v1/usage/calls'), () => failure(500, 'internal_error')));
    const { user } = await open();
    await write(user, 'Hello');
    await send(user);
    await waitFor(() => expect(calls).toHaveLength(1));
    calls[0]!.end();
    await within(column(1)).findByText('The cost could not be read');
    server.use(
      http.get(at('/huginn/v1/usage/calls'), () =>
        json({ rows: [{ call: 'cal_1', credits: 2500 }], next_cursor: null }),
      ),
    );
    await user.click(within(column(1)).getByRole('button', { name: 'Read the cost again' }));
    await within(column(1)).findByText('Cost $0.0025');
  });

  test('what was left out of a trace is named before anything is sent', async () => {
    const input = JSON.stringify({
      tools: [{ type: 'function' }],
      messages: [
        { role: 'developer', content: 'Be short.' },
        { role: 'assistant', content: null, tool_calls: [{ id: 'c' }] },
        { role: 'tool', content: '42' },
        { role: 'user', content: [{ type: 'image_url' }, { type: 'text', text: 'Why?' }] },
      ],
    });
    expect(messagesOf(input).messages).toEqual([
      { role: 'system', content: 'Be short.' },
      { role: 'user', content: 'Why?' },
    ]);
    const responses = JSON.stringify({
      instructions: 'Be short.',
      input: [
        { role: 'user', content: [{ type: 'input_text', text: 'Why?' }] },
        { type: 'function_call_output', output: '1' },
      ],
    });
    expect(messagesOf(responses).messages).toEqual([]);
    expect(messagesOf(responses, 'openai_responses')).toEqual({
      messages: [
        { role: 'system', content: 'Be short.' },
        { role: 'user', content: 'Why?' },
      ],
      left: ['toolResult'],
    });
    hand(messagesOf(input));
    await open();
    screen.getByText(
      'Left out of the call of the trace: pictures, sound or files, tool calls, tool results, the tools the model was given.',
    );
    expect(calls).toEqual([]);
  });
});
