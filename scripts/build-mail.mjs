// Turns mail/<language>/<mail>.html and .txt into what GET /_mail/<mail>?lang= answers, so that the container serves files and runs nothing.
// This copy is the source for both front ends: draupnir takes it from here with its own folders.
// Usage: node scripts/build-mail.mjs [source-folder output-folder]   (default: mail dist-mail)
//
// Output: <out>/<mail>/<language>.json with {"subject","html","text"}, and <out>/index.json with the
// default language and, for each file, its ETag. A mail may also have "words": what the mail service
// may put in place of the value of a variable. They come from words.json (language, mail, variable),
// and for account_changed from what.json (language, value of "what").
// A template names a colour, [[light.card]]; its value comes from colors.json (gen-mail-colors.mjs).
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FALLBACK = 'en';
// Odin's mail service refuses an answer over 256 KiB.
const LARGEST = 64 * 1024;

export function answer(folder, language, mail) {
  const read = (end) => readFileSync(join(folder, language, `${mail}.${end}`), 'utf8');
  const [first = '', ...rest] = read('txt').split('\n');
  const subject = first.startsWith('Subject: ') ? first.slice(9).trim() : '';
  if (!subject) throw new Error(`${language}/${mail}.txt: the first line must be "Subject: ..."`);
  const html = coloured(folder, read('html'), `${language}/${mail}.html`);
  const made = { subject, html, text: rest.join('\n').replace(/^\n+/, '') };
  const words = wordsFor(folder, language, mail);
  return words ? { ...made, words } : made;
}

function coloured(folder, html, file) {
  const place = /\[\[(\w+)\.([\w-]+)\]\]/g;
  if (!html.includes('[[')) return html;
  const colours = JSON.parse(readFileSync(join(folder, 'colors.json'), 'utf8'));
  const made = html.replace(place, (_, theme, name) => {
    const value = colours[theme]?.[name];
    if (!value) throw new Error(`${file}: colors.json has no ${theme}.${name}`);
    return value;
  });
  if (made.includes('[[')) throw new Error(`${file}: a colour that cannot be read`);
  return made;
}

function wordsFor(folder, language, mail) {
  const file = (name) => {
    const path = join(folder, name);
    if (!existsSync(path)) return undefined;
    const all = JSON.parse(readFileSync(path, 'utf8'));
    if (!all[language]) throw new Error(`${name}: nothing for ${language}`);
    return all[language];
  };
  if (mail === 'account_changed') {
    const what = file('what.json');
    if (what) return { what };
  }
  return file('words.json')?.[mail];
}

export function build(from, to) {
  const languages = readdirSync(from, { withFileTypes: true })
    .filter((one) => one.isDirectory())
    .map((one) => one.name)
    .sort();
  const mails = readdirSync(join(from, FALLBACK))
    .filter((name) => name.endsWith('.txt'))
    .map((name) => name.slice(0, -4))
    .sort();
  /** @type {{ default: string, etags: Record<string, Record<string, string>> }} */
  const index = { default: FALLBACK, etags: {} };
  rmSync(to, { recursive: true, force: true });
  for (const mail of mails) {
    mkdirSync(join(to, mail), { recursive: true });
    index.etags[mail] = {};
    for (const language of languages) {
      const body = JSON.stringify(answer(from, language, mail));
      if (Buffer.byteLength(body) > LARGEST) throw new Error(`${language}/${mail}: too large`);
      writeFileSync(join(to, mail, `${language}.json`), body);
      index.etags[mail][language] = `"${createHash('sha256').update(body).digest('hex')}"`;
    }
  }
  writeFileSync(join(to, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return index;
}

/** The language that answers `?lang=tag`: its primary part if there is a file, else the default. */
export function pick(index, mail, tag) {
  const primary = String(tag ?? '')
    .split('-')[0]
    .toLowerCase();
  return Object.hasOwn(index.etags[mail], primary) ? primary : index.default;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const [from = join(root, 'mail'), to = join(root, 'dist-mail')] = process.argv
    .slice(2)
    .map((one) => resolve(one));
  build(from, to);
  console.log('build-mail: done');
}
