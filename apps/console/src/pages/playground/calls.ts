// The calls of the playground: each column streams its own answer and is stopped by itself. They go
// with the member's own sign-in; no key is made, shown or kept. Leaving the page ends every call.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError, apiStreamCall } from '../../api/client';
import type { components } from '../../api/generated/huginn';
import { addDays, today, zone } from '../meter/days';
import { sseParser } from '../traces/sse';
import type { Message } from './draft';

export interface Column {
  id: number;
  name: string;
  /** The slug of a model and the name of a provider; empty leaves the choice to the gateway. */
  model: string;
  provider: string;
  temperature: number | null;
  maxTokens: number | null;
}

export interface Ask {
  messages: Message[];
  /** `name@version` of the prompt that was loaded. */
  prompt: string;
  /** What the provider of the column calls the limit of the answer. */
  limit: 'max_tokens' | 'max_completion_tokens';
}

export interface Run {
  state: 'running' | 'done' | 'stopped' | 'failed';
  text: string;
  /** The id of the call, once the gateway has said it. */
  call: string;
  ms: number;
  /** Why the model ended, where it did not end by itself. */
  cut?: 'length' | 'content_filter';
  error?: unknown;
}

/** The stream ended before the model said that it was done. */
export class BrokenOff extends Error {}

const record = (value: unknown): Record<string, unknown> =>
  Object.fromEntries(typeof value === 'object' && value !== null ? Object.entries(value) : []);

/** The wishes of a call: a header only for what was chosen. */
export const headersOf = (column: Column, prompt: string): Record<string, string> => ({
  ...(column.model && { 'Odin-Model': column.model }),
  ...(column.provider && { 'Odin-Provider': column.provider }),
  ...(prompt && { 'Odin-Prompt': prompt }),
});

export const bodyOf = (column: Column, { messages, limit }: Ask) => ({
  model: column.name,
  messages: messages.filter((one) => one.content.trim() !== ''),
  stream: true,
  ...(column.temperature !== null && { temperature: column.temperature }),
  ...(column.maxTokens !== null && { [limit]: column.maxTokens }),
});

async function stream(
  column: Column,
  ask: Ask,
  signal: AbortSignal,
  on: {
    call: (id: string) => void;
    text: (more: string) => void;
    cut: (why: NonNullable<Run['cut']>) => void;
  },
) {
  const response = await apiStreamCall('/huginn/v1/chat/completions', {
    body: bodyOf(column, ask),
    headers: headersOf(column, ask.prompt),
    signal,
  });
  on.call(response.headers.get('odin-call-id') ?? '');
  const reader = response.body!.getReader();
  const stop = () => void reader.cancel().catch(() => undefined);
  signal.addEventListener('abort', stop, { once: true });
  let done = false;
  let failure: ApiError | undefined;
  const parse = sseParser((_, data) => {
    if (data === '[DONE]') return void (done = true);
    let chunk: Record<string, unknown>;
    try {
      chunk = record(JSON.parse(data));
    } catch {
      return;
    }
    if (chunk['error']) {
      const { code, message } = record(chunk['error']);
      failure = new ApiError(
        200,
        typeof code === 'string' ? code : 'upstream_error',
        typeof message === 'string' ? message : '',
      );
      return;
    }
    const choices = chunk['choices'];
    const choice = record(Array.isArray(choices) ? choices[0] : undefined);
    const why = choice['finish_reason'];
    if (why === 'length' || why === 'content_filter') on.cut(why);
    const delta = record(choice['delta']);
    if (typeof delta['content'] === 'string') on.text(delta['content']);
  });
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const piece = await reader.read();
      signal.throwIfAborted();
      if (piece.done) break;
      parse(decoder.decode(piece.value, { stream: true }));
    }
  } catch (error) {
    signal.throwIfAborted();
    throw failure ?? new BrokenOff(String(error));
  } finally {
    signal.removeEventListener('abort', stop);
  }
  if (failure) throw failure;
  if (!done) throw new BrokenOff();
}

export function useRuns() {
  const [runs, setRuns] = useState<Record<number, Run>>({});
  const stops = useRef(new Map<number, AbortController>());

  useEffect(() => {
    const all = stops.current;
    return () => {
      for (const one of all.values()) one.abort();
      all.clear();
    };
  }, []);

  const send = useCallback((column: Column, ask: Ask) => {
    stops.current.get(column.id)?.abort();
    const controller = new AbortController();
    stops.current.set(column.id, controller);
    const from = performance.now();
    let run: Run = { state: 'running', text: '', call: '', ms: 0 };
    const change = (more: Partial<Run>) => {
      // A newer call of the column has taken its place.
      if (stops.current.get(column.id) !== controller) return;
      run = { ...run, ...more, ms: performance.now() - from };
      setRuns((all) => ({ ...all, [column.id]: run }));
    };
    change({});
    void stream(column, ask, controller.signal, {
      call: (call) => change({ call }),
      text: (more) => change({ text: run.text + more }),
      cut: (cut) => change({ cut }),
    }).then(
      () => change({ state: 'done' }),
      (error: unknown) =>
        change(controller.signal.aborted ? { state: 'stopped' } : { state: 'failed', error }),
    );
  }, []);

  const stop = useCallback((id: number) => stops.current.get(id)?.abort(), []);
  const forget = useCallback((id: number) => {
    stops.current.get(id)?.abort();
    stops.current.delete(id);
    setRuns((all) => Object.fromEntries(Object.entries(all).filter(([key]) => Number(key) !== id)));
  }, []);
  return { runs, send, stop, forget };
}

type UsageCall = components['schemas']['UsageCall'];
const TRIES = 15;

/**
 * What a call cost, as the meter wrote it a moment after the answer. `lost` says that it is not looked
 * for any more, or could not be; `again` looks once more.
 */
export function useCost(call: string, user: string, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ['huginn', 'calls', 'cost', call];
  const query = useQuery({
    queryKey,
    enabled: enabled && call !== '',
    queryFn: async ({ signal }) => {
      const tz = zone();
      const to = today(tz);
      const query = { from: addDays(to, -1), to, tz, user, limit: 50 };
      const { rows } = await api<{ rows: UsageCall[] }>('GET', '/huginn/v1/usage/calls', {
        query,
        signal,
      });
      return rows.find((row) => row.call === call)?.credits ?? null;
    },
    refetchInterval: ({ state }) =>
      state.data === null && state.dataUpdateCount < TRIES ? 2000 : false,
  });
  const tried = (client.getQueryState(queryKey)?.dataUpdateCount ?? 0) >= TRIES;
  return {
    credits: query.data,
    lost: typeof query.data !== 'number' && (query.isError || tried),
    again: () => void query.refetch(),
  };
}
