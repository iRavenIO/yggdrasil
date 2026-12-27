import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { parsePlain } from '../calendar/date';

export interface FilterDef {
  key: string;
  label: string;
  kind: 'text' | 'select' | 'multi' | 'date_range' | 'number_range' | 'user' | 'group' | 'tags';
  options?: { value: string; label: string }[];
  /** For a list of tags: the words when it has none. */
  empty?: string;
}

export interface NumberRange {
  min?: number;
  max?: number;
}

/** The names a filter has in the query string. */
function names({ key, kind }: FilterDef): string[] {
  if (kind === 'date_range') return [`${key}.from`, `${key}.to`];
  if (kind === 'number_range') return [`${key}.min`, `${key}.max`];
  return [key];
}

// What cannot be read from an address that was typed by hand is left out.
function read(params: URLSearchParams, def: FilterDef): unknown {
  const [first, second] = names(def) as [string, string?];
  switch (def.kind) {
    case 'multi':
    case 'tags': {
      const all = params.getAll(first).filter(Boolean);
      return all.length ? all : undefined;
    }
    case 'date_range': {
      const from = params.get(first);
      const to = params.get(second!);
      return from && to && parsePlain(from) && parsePlain(to) ? { from, to } : undefined;
    }
    case 'number_range': {
      const range: NumberRange = {};
      for (const [end, name] of [
        ['min', first],
        ['max', second!],
      ] as const) {
        const text = params.get(name);
        if (text && Number.isFinite(Number(text))) range[end] = Number(text);
      }
      return Object.keys(range).length ? range : undefined;
    }
    default:
      return params.get(first) || undefined;
  }
}

function write(params: URLSearchParams, def: FilterDef, value: unknown) {
  for (const name of names(def)) params.delete(name);
  if (value === undefined || value === null || value === '') return;
  if (Array.isArray(value)) {
    for (const item of value) params.append(def.key, String(item));
  } else if (typeof value === 'object') {
    for (const [end, part] of Object.entries(value)) {
      if (part !== undefined && part !== null) params.set(`${def.key}.${end}`, String(part));
    }
  } else params.set(def.key, String(value));
}

/** The filter lives in the address. What else is in the query string is left alone. */
export function useUrlFilters<F>(defs: FilterDef[]): [F, (next: Partial<F>) => void] {
  const [params, setParams] = useSearchParams();
  const value = useMemo(() => {
    const found: Record<string, unknown> = {};
    for (const def of defs) {
      const one = read(params, def);
      if (one !== undefined) found[def.key] = one;
    }
    return found as F;
  }, [params, defs]);

  const set = useCallback(
    (next: Partial<F>) => {
      const changed = new URLSearchParams(params);
      for (const def of defs) {
        if (Object.hasOwn(next as object, def.key)) {
          write(changed, def, (next as Record<string, unknown>)[def.key]);
        }
      }
      // The same filter again makes no entry in the history.
      if (changed.toString() !== params.toString()) setParams(changed);
    },
    [params, setParams, defs],
  );

  return [value, set];
}
