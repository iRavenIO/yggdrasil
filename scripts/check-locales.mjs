// Fails when a language of the console lacks a key of English, has one that English lacks, has an empty word, or
// loses a value such as {{name}}. French has one form more for a number: the keys that end in _many.
// Usage: node scripts/check-locales.mjs [folder]
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function words(value, prefix = '', result = new Map()) {
  for (const [name, one] of Object.entries(value)) {
    if (typeof one === 'object' && one !== null) words(one, `${prefix}${name}.`, result);
    else result.set(prefix + name, one);
  }
  return result;
}
const values = (text) =>
  [...new Set(text.match(/\{\{[^}]+\}\}|<\/?\d+\/?>/g) ?? [])].sort().join(' ');

export function differences(folder) {
  const read = (file) => words(JSON.parse(readFileSync(join(folder, file), 'utf8')));
  const english = read('en.json');
  const found = [];
  for (const file of readdirSync(folder).filter((n) => n.endsWith('.json') && n !== 'en.json')) {
    const language = read(file);
    for (const key of english.keys()) {
      if (!language.has(key)) found.push(`${file}: lacks ${key}`);
      if (
        file === 'fr.json' &&
        key.endsWith('_other') &&
        !language.has(key.replace(/_other$/, '_many'))
      )
        found.push(`${file}: lacks ${key.replace(/_other$/, '_many')}`);
    }
    for (const [key, word] of language) {
      const model =
        english.get(key) ?? (file === 'fr.json' && english.get(key.replace(/_many$/, '_other')));
      if (!model) found.push(`${file}: ${key} is not in en.json`);
      else if (typeof word !== 'string' || !word.trim()) found.push(`${file}: ${key} has no word`);
      // One of something may be written out: "1 key" or "one key".
      else if (!key.endsWith('_one') && values(word) !== values(model))
        found.push(`${file}: ${key} has other values than English`);
    }
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = resolve(
    process.argv[2] ?? fileURLToPath(new URL('../apps/console/src/locales', import.meta.url)),
  );
  const found = differences(folder);
  if (found.length) {
    console.error(`check-locales:\n${found.join('\n')}`);
    process.exitCode = 1;
  } else console.log('check-locales: passed');
}
