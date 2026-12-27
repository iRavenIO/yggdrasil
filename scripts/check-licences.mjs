// Fails on an installed dependency whose licence is not in the allowed list, which is the list for what
// is shipped. A tool of the build or the tests may have another licence when scripts/licence-tools.json
// names it with that licence and a reason, and no file of it is in what "vite build" writes.
// Usage: node scripts/check-licences.mjs [folder]   (default: the repository)
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const allowed = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'OFL-1.1',
  'CC0-1.0',
  'Unlicense',
]);

const isWord = (token, word) => token === word || token === word.toLowerCase();

// SPDX expression: OR needs one allowed side, AND needs both. WITH and "+" are not on the list.
// An operator is written all in capitals or all in small letters.
export function isAllowed(expression) {
  const tokens = String(expression).match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  let broken = false;
  const term = () => {
    const token = tokens[at++];
    if (token === '(') {
      const value = either();
      if (tokens[at++] !== ')') broken = true;
      return value;
    }
    if (token === undefined || token === ')') broken = true;
    if (tokens[at] === 'WITH') {
      at += 2;
      return false;
    }
    return allowed.has(token);
  };
  const both = () => {
    let value = term();
    while (isWord(tokens[at], 'AND')) {
      at += 1;
      value = term() && value;
    }
    return value;
  };
  const either = () => {
    let value = both();
    while (isWord(tokens[at], 'OR')) {
      at += 1;
      value = both() || value;
    }
    return value;
  };
  const result = either();
  return result && !broken && at === tokens.length;
}

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

function licenceOf(manifest) {
  const one = (value) => (typeof value === 'string' ? value : value?.type);
  if (manifest.license) return one(manifest.license);
  // The old "licenses" array offers a choice.
  if (Array.isArray(manifest.licenses)) return manifest.licenses.map(one).join(' OR ') || undefined;
  return undefined;
}

// Where Node would find "name" when the package at "from" asks for it.
function find(packages, from, name) {
  let base = from;
  for (;;) {
    const key = `${base ? `${base}/` : ''}node_modules/${name}`;
    if (packages[key]) return packages[key].link ? packages[key].resolved : key;
    if (!base) return undefined;
    const cut = base.lastIndexOf('node_modules/');
    base = cut > 0 ? base.slice(0, cut - 1) : '';
  }
}

const needs = (entry) =>
  Object.keys({
    ...entry.dependencies,
    ...entry.devDependencies,
    ...entry.optionalDependencies,
    ...entry.peerDependencies,
  });

// The direct dependencies of the repository that bring each package.
function broughtBy(packages) {
  const result = new Map();
  const own = Object.keys(packages).filter((key) => !key.includes('node_modules/'));
  for (const workspace of own) {
    for (const name of needs(packages[workspace])) {
      const queue = [find(packages, workspace, name)];
      const seen = new Set();
      while (queue.length) {
        const key = queue.pop();
        if (!key || seen.has(key) || !key.includes('node_modules/')) continue;
        seen.add(key);
        if (!result.has(key)) result.set(key, new Set());
        result.get(key).add(name);
        for (const next of needs(packages[key])) queue.push(find(packages, key, next));
      }
    }
  }
  return result;
}

// The package a module of the graph belongs to, or nothing for a module of our own.
export function packageOf(id) {
  const parts = String(id).replaceAll('\\', '/').split('?')[0].split('/node_modules/');
  if (parts.length < 2) return undefined;
  const [first, second] = parts.at(-1).split('/');
  return first.startsWith('@') ? `${first}/${second}` : first;
}

// The packages that a style sheet imports. The build puts them into the sheet itself, so they are in
// no module of the graph.
function importedBySheet(file, seen, names) {
  if (seen.has(file) || !existsSync(file)) return;
  seen.add(file);
  for (const [, target] of readFileSync(file, 'utf8').matchAll(
    /@import\s+(?:url\()?\s*["']([^"']+)["']/g,
  )) {
    if (target.startsWith('.') || target.startsWith('/')) {
      importedBySheet(resolve(dirname(file), target), seen, names);
      continue;
    }
    const [first, second] = target.split('/');
    names.add(first.startsWith('@') ? `${first}/${second}` : first);
    for (let at = dirname(file); at !== dirname(at); at = dirname(at)) {
      const found = join(at, 'node_modules', target);
      if (found.endsWith('.css') && existsSync(found)) importedBySheet(found, seen, names);
    }
  }
}

// Every package with a file in the module graph of a build.
async function builtFrom(configFile) {
  const { build } = await import('vite');
  const ids = new Set();
  await build({
    root: dirname(configFile),
    configFile,
    logLevel: 'silent',
    build: { write: false },
    plugins: [
      {
        name: 'licence-graph',
        enforce: 'post',
        generateBundle(_, bundle) {
          for (const id of this.getModuleIds()) ids.add(id);
          for (const output of Object.values(bundle)) {
            for (const id of output.originalFileNames ?? [])
              ids.add(resolve(dirname(configFile), id));
          }
        },
      },
    ],
  });
  if (ids.size === 0) throw new Error(`${configFile}: the build gave no module graph`);
  const names = new Set([...ids].map(packageOf).filter(Boolean));
  const seen = new Set();
  for (const id of ids) {
    const file = String(id).split('?')[0];
    if (file.endsWith('.css')) importedBySheet(file, seen, names);
  }
  return names;
}

async function check(folder) {
  const lock = join(folder, 'package-lock.json');
  if (!existsSync(lock) || !existsSync(join(folder, 'node_modules'))) {
    console.error(
      `check-licences: ${folder} has no package-lock.json and node_modules. Run npm ci.`,
    );
    return 2;
  }
  const { packages } = json(lock);
  const brought = broughtBy(packages);
  let checked = 0;
  let failed = 0;
  const list = join(folder, 'scripts', 'licence-tools.json');
  const { builds = [], tools = {} } = existsSync(list) ? json(list) : {};
  const seen = new Set();
  for (const [key, entry] of Object.entries(packages)) {
    if (!key.includes('node_modules/') || entry.link) continue;
    // A package for another platform is not installed: the lock file then gives its licence.
    const manifest = join(folder, key, 'package.json');
    const licence = licenceOf(existsSync(manifest) ? json(manifest) : entry);
    checked += 1;
    const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
    if (tool && licence === tool.licence) seen.add(name);
    if (licence && (isAllowed(licence) || licence === tool?.licence)) continue;
    failed += 1;
    const by = [...(brought.get(key) ?? [])].sort().join(', ') || 'unknown';
    console.error(`${name}@${entry.version}: ${licence ?? 'no licence'} (brought by: ${by})`);
  }
  const wrong = [];
  for (const [name, tool] of Object.entries(tools)) {
    if (!tool.licence || !tool.reason) wrong.push(`${name}: the list needs a licence and a reason`);
    else if (!seen.has(name)) wrong.push(`${name}: not installed with the listed ${tool.licence}`);
  }
  if (Object.keys(tools).length) {
    if (!builds.length) wrong.push('no build is named, so nothing shows that no tool is shipped');
    for (const config of builds) {
      for (const name of await builtFrom(join(folder, config))) {
        if (Object.hasOwn(tools, name)) {
          wrong.push(`${name}: a file of it is in what vite build writes (${config})`);
        }
      }
    }
  }
  for (const line of wrong) console.error(line);
  if (failed) {
    console.error(`check-licences: ${failed} of ${checked} packages are outside the allowed list.`);
  }
  if (failed || wrong.length) return 1;
  console.log(`check-licences: passed, ${checked} packages`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  process.exitCode = await check(resolve(process.argv[2] ?? root));
}
