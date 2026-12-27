// Fails on a raw value of the look outside tokens.css: a colour, a size, a space, a radius, a font, a
// shadow or a duration; and on a name that tokens.css does not have: Tailwind then makes no CSS for the
// class, and var() gives nothing, and neither says so.
// A value or a name of the look before (old-look.json) fails too.
// 0, a line of one pixel by its class (border, h-px), parts of a whole (1/2, 100%) and the path of a
// drawing are not raw values. What else may stay is in token-exceptions.json, each with its reason. Files
// still to be rebuilt are listed there too: what is found in them is counted and does not fail, and a
// file of the list in which nothing is found does, so that the list only gets shorter.
// Usage: node scripts/check-tokens.mjs [--exceptions=file] [folder ...]
// (default: packages and apps with token-exceptions.json; a folder has no exceptions but those of a file)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const flag = '--exceptions=';
const given = process.argv.slice(2).filter((one) => !one.startsWith(flag));
const list = process.argv.find((one) => one.startsWith(flag))?.slice(flag.length);
const folders = given.length
  ? given.map((f) => resolve(f))
  : ['packages', 'apps'].map((f) => join(root, f));

const installed = new Set(['node_modules', 'dist', 'storybook-static']);
// Left out of the normal run only, so that a test can point the check at a fixture.
const leftOut = new Set(['generated', 'fixtures', '__fixtures__']);
const exceptions = list ?? (given.length ? undefined : join(root, 'scripts/token-exceptions.json'));
const { allowed, stillToRebuild } = exceptions
  ? JSON.parse(readFileSync(exceptions, 'utf8'))
  : { allowed: [], stillToRebuild: [] };

// The look before the supplement of the design: its values and its names are refused everywhere, also in
// tokens.css and in the design's own files.
const before = JSON.parse(readFileSync(join(root, 'scripts/old-look.json'), 'utf8'));
const old = [
  ['old value', new RegExp(`(?:${before.values.join('|')})(?![\\da-f])`, 'gi')],
  ['old name', new RegExp(`(?<![\\w])(?:${before.names.join('|')})`, 'g')],
];

const theme = readFileSync(join(root, 'packages/ui/src/tokens.css'), 'utf8');
/** The names of one kind that a class can use. */
const names = (kind) =>
  new Set([...theme.matchAll(new RegExp(`--${kind}-([a-z][\\w-]*)\\s*:`, 'g'))].map((m) => m[1]));
const steps = new Set([...theme.matchAll(/--spacing-([\w.]+)\s*:/g)].map((match) => match[1]));
const declared = new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));

const named =
  'black|white|red|green|blue|yellow|orange|purple|pink|gr[ae]y|silver|maroon|olive|lime|aqua|teal|navy|fuchsia|cyan|magenta';
const rules = [
  ['raw colour', /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi],
  ['raw colour', /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi],
  [
    'raw colour',
    /(?<![\w-])color\(\s*(?:from\b|srgb|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz)/gi,
  ],
  [
    'raw colour',
    new RegExp(
      `(?<![\\w-])(?:color|background(?:-?color)?|border(?:-?color)?|fill|stroke)\\s*:\\s*['"]?(?:${named})(?![\\w-])`,
      'gi',
    ),
  ],
  ['raw size', /(?<![\w.])(?:\d*\.)?\d+(?:px|rem|em|ch|ex|vw|vh|dvh|svh|pt)(?![\w-])/g],
  // A bare number in a style of React is a number of px.
  [
    'raw size',
    /(?<=style=\{\{[^}]*)(?:padding|margin|gap|width|height|inset|top|left|right|bottom|fontSize|borderRadius)\w*\s*:\s*[1-9][\d.]*(?![\w.%])/g,
  ],
  ['raw size', /(?<![\w-])(?:leading|tracking)-\[[^\]]*\]/g],
  ['raw radius', /(?<![\w-])(?:border-?radius)\s*:\s*['"]?[\d.][^;,'"}]*/gi],
  ['raw radius', /(?<![\w-])rounded(?:-[a-z]{1,2})?-\[[^\]]*\]/g],
  ['raw font', /(?<![\w-])(?:font-?family)\s*:\s*(?!\s*['"]?var\()['"]?[a-z"'][^;}\n]*/gi],
  ['raw font', /(?<![\w-])font-\[[^\]]*\]/g],
  ['raw shadow', /(?<![\w-])(?:box-?shadow)\s*:\s*(?!\s*['"]?(?:var\(|none))['"]?[^;}\n]+/gi],
  ['raw shadow', /(?<![\w-])(?:drop-)?shadow-\[[^\]]*\]/g],
  ['raw duration', /(?<![\w.-])(?:\d*\.)?\d+m?s(?![\w-])/g],
  ['raw duration', /(?<![\w-])(?:duration|delay)-(?:\d+|\[[^\]]*\])(?![\w-])/g],
];

const spaced =
  '[pm][xysetrbl]?|gap(?:-[xy])?|space-[xy]|w|h|size|(?:min|max)-[wh]|inset(?:-[xyse])?|top|bottom|left|right|start|end|basis|translate-[xy]|indent|scroll-[mp][xysetrbl]?';
const stepClass = new RegExp(
  `(?<![\\w.\\-\\[])-?(?:${spaced})-(\\d+(?:\\.\\d+)?)(?![\\w./%-])`,
  'g',
);
// Classes that take their value from a scale of tokens.css, with what else may stand there.
const start = String.raw`(?<![\w./@-])`;
const end = String.raw`(?![\w-])`;
const scales = [
  {
    kind: 'radius',
    class: new RegExp(`${start}rounded(?:-(?:[setblr]|[setblr]{2}))?(?:-([a-z\\d]+))?${end}`, 'g'),
    known: new Set([...names('radius'), 'none']),
    // The bare class has no value of ours.
    bare: true,
  },
  {
    kind: 'shadow',
    class: new RegExp(`${start}shadow-([a-z\\d]+)${end}`, 'g'),
    known: new Set([...names('shadow'), 'none']),
  },
  {
    kind: 'text size',
    class: new RegExp(`${start}text-(xs|sm|base|md|lg|\\d?xl)${end}`, 'g'),
    known: names('text'),
  },
  {
    kind: 'duration',
    class: new RegExp(`${start}duration-([a-z]+)${end}`, 'g'),
    known: names('transition-duration'),
  },
  {
    kind: 'font',
    class: new RegExp(
      `${start}font-(serif|thin|extralight|light|normal|extrabold|black)${end}`,
      'g',
    ),
    known: new Set([...names('font'), ...names('font-weight')]),
  },
  {
    kind: 'width',
    class: new RegExp(`${start}(?:min-w|max-w|w|basis)-(\\d?xs|sm|md|lg|\\d?xl)${end}`, 'g'),
    known: names('container'),
  },
  {
    kind: 'movement',
    class: new RegExp(`${start}(?:animate|ease)-([a-z]+)${end}`, 'g'),
    known: new Set([...names('animate'), ...names('ease'), 'none', 'linear']),
  },
  {
    kind: 'colour',
    class: new RegExp(
      `${start}(?:bg|text|border|outline|fill|stroke|accent|caret|decoration|divide|ring|placeholder)-([a-z][a-z\\d]*(?:-[a-z\\d]+)*)${end}`,
      'g',
    ),
    known: new Set([
      ...names('color'),
      ...names('text'),
      ...'transparent current none hidden dashed solid dotted clip start end center left right wrap nowrap balance pretty ellipsis collapse separate t b s e x y'.split(
        ' ',
      ),
    ]),
    // border-s-warning, outline-offset-2: what comes first is no colour.
    side: /^(?:[tbsexy]|offset|spacing)-/,
  },
];
// A variable that a library or the code itself sets, not tokens.css.
const foreign = /^--(?:radix|cmdk|tw|width$|space-unsaved$)/;

function* files(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      if (installed.has(entry.name) || (!given.length && leftOut.has(entry.name))) continue;
      yield* files(path);
    } else if (/\.(ts|tsx|css)$/.test(entry.name) && entry.name !== 'tokens.css') {
      yield path;
    }
  }
}

/** The code without its comments, with every line and column where it was. */
const withoutComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`\w/])\/\/[^\n]*/g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );

function* findings(file, text) {
  const lines = withoutComments(text).split('\n');
  // The place a class can stand: in the code of a component, inside quotes.
  const quoted = (line) =>
    /['"`]/.test(line) || /^\s*[\w[\]:()&>./*!-]+(?:\s+[\w[\]:()&>./*!-]+)*\s*$/.test(line);
  for (const [index, line] of lines.entries()) {
    for (const [kind, pattern] of [...old, ...rules]) {
      for (const match of line.matchAll(pattern)) yield [index + 1, kind, match[0]];
    }
    for (const match of line.matchAll(/var\((--[\w-]+)|-\((--[\w-]+)\)/g)) {
      const name = match[1] ?? match[2];
      if (!declared.has(name) && !foreign.test(name)) yield [index + 1, 'no token', name];
    }
    if (!/\.tsx?$/.test(file)) continue;
    for (const match of line.matchAll(stepClass)) {
      if (!steps.has(match[1])) yield [index + 1, 'no spacing step', match[0]];
    }
    if (!quoted(line)) continue;
    for (const scale of scales) {
      for (const match of line.matchAll(scale.class)) {
        const word = scale.side ? match[1]?.replace(scale.side, '') : match[1];
        if (word === undefined ? !scale.bare : scale.known.has(word) || /^\d/.test(word)) continue;
        // The bare word "rounded" is a class only inside a list of classes.
        if (match[1] === undefined && !/class|['"`][^'"`]*\brounded\b[^'"`]*['"`]/.test(line))
          continue;
        yield [index + 1, `no ${scale.kind}`, match[0]];
      }
    }
  }
}

const may = allowed.map((one) => ({
  ...one,
  files: new RegExp(one.files),
  value: new RegExp(`^(?:${one.value})$`),
  used: false,
}));
let found = 0;
let later = 0;
const open = new Set();
for (const folder of folders) {
  if (!existsSync(folder)) {
    console.error(`check-tokens: no such folder: ${folder}`);
    process.exit(2);
  }
  for (const file of files(folder)) {
    const name = relative(root, file);
    for (const [line, kind, value] of findings(file, readFileSync(file, 'utf8'))) {
      const exception = may.find((one) => one.files.test(name) && one.value.test(value));
      if (exception) {
        exception.used = true;
      } else if (stillToRebuild.includes(name)) {
        open.add(name);
        later += 1;
      } else {
        console.error(`${relative(process.cwd(), file)}:${line}: ${kind} "${value}"`);
        found += 1;
      }
    }
  }
}

// These may hold a value, but not an old one.
if (!given.length) {
  const design = ['DESIGN.md', 'ui.css', 'tokens/tokens.css', 'tokens/tokens.json'];
  for (const name of [
    'packages/ui/src/tokens.css',
    ...design.map((one) => `design/iraven/${one}`),
  ]) {
    for (const [index, line] of readFileSync(join(root, name), 'utf8').split('\n').entries()) {
      for (const [kind, pattern] of old) {
        for (const match of line.matchAll(pattern)) {
          console.error(`${name}:${index + 1}: ${kind} "${match[0]}"`);
          found += 1;
        }
      }
    }
  }
}

for (const one of may) {
  if (one.reason && one.used) continue;
  console.error(
    `token-exceptions.json: ${one.reason ? 'not needed any more' : 'no reason'}: ${one.files.source} ${one.value.source}`,
  );
  found += 1;
}
for (const name of stillToRebuild) {
  if (open.has(name)) continue;
  console.error(`token-exceptions.json: nothing left to rebuild: ${name}`);
  found += 1;
}

if (found) {
  console.error(`check-tokens: ${found} found. Use a token from tokens.css.`);
  process.exit(1);
}
if (stillToRebuild.length) {
  console.log(
    `check-tokens: still to rebuild: ${later} raw values in ${stillToRebuild.length} files`,
  );
  for (const name of stillToRebuild) console.log(`  ${name}`);
}
console.log('check-tokens: passed');
