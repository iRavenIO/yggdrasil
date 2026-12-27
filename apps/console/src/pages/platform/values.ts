// What a setting's value may be, judged before it is sent. The server
// judges again; nothing here decides what is stored.
import type { components } from '../../api/generated/odin';

export type Setting = components['schemas']['Setting'];

export const LOGO = 'odin.brand.logo_url';

export const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];

export const pairs = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.entries(value).map(([key, one]) => ({ key, value: String(one) }))
    : [];

/** A value in words, for "default: ..." and for who may not write. */
export function written(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(String).join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** A logo as the content policy takes it: a path here, https, or http for this machine. */
export function logoAllowed(value: string): boolean {
  if (value === '') return true;
  if (/[\s;,'"\\]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'https:' || (url.protocol === 'http:' && local);
  } catch {
    return false;
  }
}

function fits(value: string, format: string): boolean {
  try {
    if (format === 'url') return /^https?:$/.test(new URL(value).protocol);
    if (format === 'hex_color') return /^#[0-9a-fA-F]{6}$/.test(value);
    if (format === 'timezone') return Boolean(new Intl.DateTimeFormat('en', { timeZone: value }));
    if (format === 'bcp47') return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
  // A format this console does not know is the server's to judge.
  return true;
}

export interface Problem {
  key: string;
  values?: Record<string, string | number>;
}

/** Why a typed value cannot be sent, or nothing. */
export function problem(setting: Setting, value: unknown): Problem | undefined {
  const { min, max, allowed, format, max_items: most } = setting.limits;
  if (setting.type === 'number') {
    if (typeof value !== 'number' || !Number.isInteger(value)) return { key: 'number' };
    if (min !== null && value < min) return { key: 'min', values: { min } };
    if (max !== null && value > max) return { key: 'max', values: { max } };
  }
  if (setting.type === 'text' && typeof value === 'string') {
    if (setting.name === LOGO) return logoAllowed(value) ? undefined : { key: 'logo' };
    if (value && format && !fits(value, format)) return { key: 'format', values: { format } };
  }
  if (setting.type === 'list') {
    const list = texts(value);
    const limit = most ?? 50;
    if (list.length > limit) return { key: 'items', values: { max: limit } };
    const other = allowed && list.find((one) => !allowed.includes(one));
    if (other) return { key: 'allowed', values: { value: other, list: allowed.join(', ') } };
  }
  return undefined;
}
