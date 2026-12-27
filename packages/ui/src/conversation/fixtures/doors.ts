// Made-up bodies of the three doors, after the public API reference of each format: OpenAI Chat
// Completions, Anthropic Messages and OpenAI Responses, each request, whole answer and stream.

export const picture = `odin-media://${'b'.repeat(64)}/image/png`;
const json = JSON.stringify;
const sse = (events: object[]) =>
  events
    .map((e) => `event: ${(e as { type?: string }).type ?? 'message'}\ndata: ${json(e)}\n\n`)
    .join('');

export const chat = {
  door: 'openai_chat',
  input: json({
    model: 'demo',
    messages: [
      { role: 'system', content: 'Answer briefly.' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is in this picture?' },
          { type: 'image_url', image_url: { url: picture } },
        ],
      },
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name: 'look', arguments: '{"zoom":2}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'call_1', content: 'a red kite' },
    ],
  }),
  output: json({ choices: [{ index: 0, message: { role: 'assistant', content: 'A red kite.' } }] }),
  stream: [
    { choices: [{ index: 0, delta: { role: 'assistant', content: 'A red ' } }] },
    { choices: [{ index: 0, delta: { content: 'kite.' } }] },
    {
      choices: [
        {
          index: 0,
          delta: {
            tool_calls: [
              { index: 0, id: 'call_2', function: { name: 'save', arguments: '{"as":' } },
            ],
          },
        },
      ],
    },
    {
      choices: [
        { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"kite"}' } }] } },
      ],
    },
  ]
    .map((e) => `data: ${json(e)}\n\n`)
    .join('')
    .concat('data: [DONE]\n\n'),
};

export const messages = {
  door: 'anthropic_messages',
  input: json({
    model: 'demo',
    system: 'Answer briefly.',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is in this picture?' },
          { type: 'image', source: { type: 'url', url: picture } },
        ],
      },
      {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'call_1', name: 'look', input: { zoom: 2 } }],
      },
      {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'a red kite' }],
      },
    ],
  }),
  output: json({ role: 'assistant', content: [{ type: 'text', text: 'A red kite.' }] }),
  stream: sse([
    { type: 'message_start', message: { role: 'assistant', content: [] } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A red ' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'kite.' } },
    {
      type: 'content_block_start',
      index: 1,
      content_block: { type: 'tool_use', id: 'call_2', name: 'save', input: {} },
    },
    {
      type: 'content_block_delta',
      index: 1,
      delta: { type: 'input_json_delta', partial_json: '{"as":' },
    },
    {
      type: 'content_block_delta',
      index: 1,
      delta: { type: 'input_json_delta', partial_json: '"kite"}' },
    },
    { type: 'message_stop' },
  ]),
};

export const responses = {
  door: 'openai_responses',
  input: json({
    model: 'demo',
    instructions: 'Answer briefly.',
    input: [
      {
        role: 'user',
        content: [
          { type: 'input_text', text: 'What is in this picture?' },
          { type: 'input_image', image_url: picture },
        ],
      },
      { type: 'function_call', call_id: 'call_1', name: 'look', arguments: '{"zoom":2}' },
      { type: 'function_call_output', call_id: 'call_1', output: 'a red kite' },
    ],
  }),
  output: json({
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: 'A red kite.' }],
      },
    ],
  }),
  stream: sse([
    {
      type: 'response.output_item.added',
      output_index: 0,
      item: { type: 'message', role: 'assistant', content: [] },
    },
    { type: 'response.output_text.delta', output_index: 0, delta: 'A red ' },
    { type: 'response.output_text.delta', output_index: 0, delta: 'kite.' },
    {
      type: 'response.output_item.added',
      output_index: 1,
      item: { type: 'function_call', call_id: 'call_2', name: 'save', arguments: '' },
    },
    { type: 'response.function_call_arguments.delta', output_index: 1, delta: '{"as":' },
    { type: 'response.function_call_arguments.delta', output_index: 1, delta: '"kite"}' },
  ]),
};
