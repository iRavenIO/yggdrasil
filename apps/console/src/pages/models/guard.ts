// The config of a guard, read into what a form edits and back.
import type { Guard } from '../../api/hooks/huginn';

export const plain = ['email', 'phone', 'card', 'iban', 'ip_address'] as const;
export const detectors = [...plain, 'words', 'regex', 'max_chars'] as const;
export type Detector = (typeof detectors)[number];
export const sends = ['last_user_message', 'all_messages'] as const;

export interface Draft {
  title: string;
  kind: 'pattern' | 'model';
  stage: 'input' | 'output';
  action: 'mask' | 'refuse' | 'flag';
  stream_mode: 'hold' | 'chunk';
  on_error: 'allow' | 'refuse';
  enabled: boolean;
  names: string[];
  detectors: Detector[];
  words: string;
  patterns: string;
  max: number | null;
  model: string;
  instruction: string;
  send: (typeof sends)[number];
}

export const newDraft: Draft = {
  title: '',
  kind: 'pattern',
  stage: 'input',
  // A new guard only watches.
  action: 'flag',
  stream_mode: 'hold',
  on_error: 'refuse',
  enabled: true,
  names: [],
  detectors: [],
  words: '',
  patterns: '',
  max: null,
  model: '',
  instruction: '',
  send: 'last_user_message',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const only = (value: Record<string, unknown>, ...keys: string[]) =>
  Object.keys(value).sort().join() === keys.sort().join();
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

function readPattern(config: Record<string, unknown>): Partial<Draft> | null {
  const list: unknown = config['detectors'];
  if (!only(config, 'detectors') || !Array.isArray(list)) return null;
  const out: Partial<Draft> = { detectors: [] };
  for (const entry of list.map((one: unknown) => one)) {
    if (!isRecord(entry)) return null;
    const name = detectors.find((one) => one === entry['detector']);
    if (!name || out.detectors!.includes(name)) return null;
    out.detectors!.push(name);
    if (name === 'words') {
      const words = entry['words'];
      // One on each line: a word with a line break cannot be edited.
      if (!only(entry, 'detector', 'words') || !strings(words)) return null;
      if (words.some((w) => w.includes('\n'))) return null;
      out.words = words.join('\n');
    } else if (name === 'regex') {
      const patterns = entry['patterns'];
      if (!only(entry, 'detector', 'patterns') || !strings(patterns)) return null;
      if (patterns.some((p) => p.includes('\n'))) return null;
      out.patterns = patterns.join('\n');
    } else if (name === 'max_chars') {
      const max = entry['max'];
      if (!only(entry, 'detector', 'max') || typeof max !== 'number') return null;
      out.max = max;
    } else if (!only(entry, 'detector')) return null;
  }
  return out;
}

function readModel(config: Record<string, unknown>): Partial<Draft> | null {
  const { name, instruction, send } = config;
  if (!only(config, 'name', 'instruction', 'send')) return null;
  if (typeof name !== 'string' || typeof instruction !== 'string') return null;
  if (send === 'answer') return { model: name, instruction };
  const to = sends.find((one) => one === send);
  return to ? { model: name, instruction, send: to } : null;
}

/** The guard as the console can edit it, or null: then it is shown and never written. */
export function readGuard(guard: Guard): Draft | null {
  const kind = (['pattern', 'model'] as const).find((one) => one === guard.kind);
  const stage = (['input', 'output'] as const).find((one) => one === guard.stage);
  const action = (['mask', 'refuse', 'flag'] as const).find((one) => one === guard.action);
  const stream_mode = (['hold', 'chunk'] as const).find((one) => one === guard.stream_mode);
  const on_error = (['allow', 'refuse'] as const).find((one) => one === guard.on_error);
  const config: unknown = guard.config;
  if (!kind || !stage || !action || !stream_mode || !on_error || !isRecord(config)) return null;
  const inside = kind === 'pattern' ? readPattern(config) : readModel(config);
  if (!inside) return null;
  const { title, enabled, names } = guard;
  const shared = { title, kind, stage, action, stream_mode, on_error, enabled, names };
  return { ...newDraft, ...shared, ...inside };
}

const lines = (text: string) => text.split('\n').filter((line) => line.trim() !== '');

/** What is missing before a draft can be sent: the key of the words that say so. */
export function missing(draft: Draft): string[] {
  const out: string[] = [];
  if (!draft.title.trim()) out.push('needTitle');
  if (draft.kind === 'model') {
    if (!draft.model) out.push('needModel');
    if (!draft.instruction.trim()) out.push('needInstruction');
    return out;
  }
  const on = (name: Detector) => draft.detectors.includes(name);
  if (draft.detectors.length === 0) out.push('needDetector');
  if (on('words') && lines(draft.words).length === 0) out.push('needWords');
  const patterns = lines(draft.patterns);
  if (
    on('regex') &&
    (patterns.length === 0 || patterns.length > 20 || patterns.some((p) => [...p].length > 500))
  )
    out.push('needPatterns');
  if (on('max_chars') && !(draft.max && Number.isInteger(draft.max) && draft.max > 0))
    out.push('needMax');
  return out;
}

export function body(draft: Draft): object {
  const config =
    draft.kind === 'model'
      ? {
          name: draft.model,
          instruction: draft.instruction,
          send: draft.stage === 'output' ? 'answer' : draft.send,
        }
      : {
          detectors: draft.detectors.map((detector) => ({
            detector,
            ...(detector === 'words' && { words: lines(draft.words) }),
            ...(detector === 'regex' && { patterns: lines(draft.patterns) }),
            ...(detector === 'max_chars' && { max: draft.max }),
          })),
        };
  const { title, kind, stage, stream_mode, on_error, enabled, names } = draft;
  // A model guard never masks.
  const action = kind === 'model' && draft.action === 'mask' ? 'refuse' : draft.action;
  return {
    title: title.trim(),
    kind,
    stage,
    action,
    config,
    stream_mode,
    names,
    on_error,
    enabled,
  };
}

/** A guard as it is tried on past calls: its title changes nothing there. */
export const untitled = (guard: object): object =>
  Object.fromEntries(Object.entries(guard).filter(([key]) => key !== 'title'));

/** What a member should know before an answer's stream is guarded in chunks. */
export function chunkWarnings(draft: Pick<Draft, 'kind' | 'detectors'>): string[] {
  if (draft.kind === 'model') return ['chunkModel'];
  return draft.detectors.includes('max_chars') ? ['chunkMax', 'chunkLong'] : ['chunkLong'];
}
