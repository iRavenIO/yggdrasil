// The shared package is called @iraven/odin-ui. This refuses its earlier names in every file.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// Put together, so that this file does not hold them itself.
const old = new RegExp(['ui', 'client'].map((name) => `@odin/${name}(?![a-z-])`).join('|'));

const files = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], {
  encoding: 'utf8',
}).split('\0');

for (const file of files.filter(Boolean)) {
  const path = join(root, file);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
  readFileSync(path, 'utf8')
    .split('\n')
    .forEach((line, at) => {
      if (!old.test(line)) return;
      console.error(`check:names: ${file}:${at + 1} holds an old package name.`);
      process.exitCode = 1;
    });
}
