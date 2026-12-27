// The words of an alert, keyed by its key.
import type { i18n } from 'i18next';

const id = /^[a-z]{3,4}_[0-9A-Za-z]+$/;

/** The sentence of the whole key, else of the key without its last part when that is an id. */
export function alertWords(words: i18n, key: string): { text: string; id?: string } {
  const sentence = (of: string): string | undefined => {
    const found: unknown = words.getResource(
      words.resolvedLanguage ?? 'en',
      'translation',
      `alerts.${of}`,
    );
    return typeof found === 'string' ? found : undefined;
  };
  const whole = sentence(key);
  if (whole) return { text: whole };
  const dot = key.lastIndexOf('.');
  const last = key.slice(dot + 1);
  const kind = dot > 0 && id.test(last) ? sentence(key.slice(0, dot)) : undefined;
  // A key that has no words is shown as it is.
  return kind ? { text: kind, id: last } : { text: key };
}
