import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { isAllowed } from './check-licences.mjs';

const made = [];
afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function folderWith(files) {
  const folder = mkdtempSync(join(tmpdir(), 'ygg-'));
  made.push(folder);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

const run = (script, ...args) =>
  spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    encoding: 'utf8',
  });

describe('check-tokens', () => {
  it.each([
    ['a hex colour', 'a.css', '\n.a { color: #fff; }\n', '#fff'],
    ['a pixel value', 'a.tsx', '\nexport const a = "w-[12px]";\n', '12px'],
    ['a colour function', 'a.ts', '\nexport const a = "oklch(0.5 0.1 200)";\n', 'oklch('],
  ])('fails on %s, naming file and line', (_, name, text, value) => {
    const result = run('check-tokens.mjs', folderWith({ [name]: text }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${name}:2:`);
    expect(result.stderr).toContain(value);
  });

  it.each([
    ['colour', 'a.tsx', 'const a = "bg-[#123456]";', 'raw colour "#123456"'],
    ['value of the old look', 'a.ts', "const a = '#cc4a17';", 'old value "#cc4a17"'],
    ['name of the old look', 'a.tsx', 'const a = "bg-tint-pink";', 'old name "bg-tint-"'],
    ['chart of the old look', 'a.tsx', 'const a = "fill-chart-5";', 'old name "fill-chart-5"'],
    ['colour by its name', 'a.css', '.a { color: red; }', 'raw colour "color: red"'],
    ['size in px', 'a.css', '.a { width: 13px; }', 'raw size "13px"'],
    ['size in rem', 'a.tsx', 'const a = "max-w-[28rem]";', 'raw size "28rem"'],
    ['size as a bare number', 'a.tsx', '<p style={{ width: 13 }} />', 'raw size "width: 13"'],
    ['space', 'a.tsx', 'const a = "p-[0.3rem]";', 'raw size "0.3rem"'],
    ['radius', 'a.css', '.a { border-radius: 50%; }', 'raw radius "border-radius: 50%"'],
    ['radius in a class', 'a.tsx', 'const a = "rounded-t-[7%]";', 'raw radius "rounded-t-[7%]"'],
    ['font', 'a.css', '.a { font-family: Arial; }', 'raw font "font-family: Arial"'],
    ['font in a script', 'a.ts', "const a = { fontFamily: 'Arial' };", 'raw font'],
    ['shadow', 'a.css', '.a { box-shadow: 0 0 black; }', 'raw shadow'],
    ['shadow in a class', 'a.tsx', 'const a = "shadow-[0_0_black]";', 'raw shadow'],
    ['duration', 'a.css', '.a { transition: color 150ms; }', 'raw duration "150ms"'],
    ['duration in a class', 'a.tsx', 'const a = "duration-150";', 'raw duration "duration-150"'],
  ])('fails on a raw %s', (_, name, text, says) => {
    const result = run('check-tokens.mjs', folderWith({ [name]: `\n${text}\n` }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${name}:2: ${says}`);
  });

  it.each([
    ['bg-sunk', 'no colour "bg-sunk"'],
    ['border-s-petrol', 'no colour "border-s-petrol"'],
    ['rounded-md', 'no radius "rounded-md"'],
    ['shadow-lg', 'no shadow "shadow-lg"'],
    ['text-xs', 'no text size "text-xs"'],
    ['font-serif', 'no font "font-serif"'],
    ['duration-slow', 'no duration "duration-slow"'],
    ['max-w-lg', 'no width "max-w-lg"'],
    ['animate-pulse', 'no movement "animate-pulse"'],
    ['w-(--width-gone)', 'no token "--width-gone"'],
  ])('fails on %s, a name that tokens.css does not have', (name, says) => {
    const result = run('check-tokens.mjs', folderWith({ 'a.tsx': `<p className="${name}" />\n` }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`a.tsx:1: ${says}`);
  });

  it('leaves alone what is no raw value: comments, zero, parts of a whole, a drawing, our names', () => {
    const text = [
      '// 12px, #123456, 200ms and rounded-md in a comment',
      '<p className="h-px w-1/2 border-t-2 border-border bg-card text-page rounded-row shadow-menu duration-fast outline-offset-2" />',
      '<p style={{ width: `${part * 100}%`, top: 0 }} />',
      '<path d="M337.671 107.184 408 95.387a30 30 0 0 0-21.727-11.59" />',
      "const at = new URL('https://a.example/x'); // 3px",
    ].join('\n');
    const result = run('check-tokens.mjs', folderWith({ 'a.tsx': `${text}\n` }));
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  describe('the list of exceptions', () => {
    const wide = '<p className="w-[13px]" />\n';
    const check = (files, list) => {
      const folder = folderWith({ ...files, 'list.json': JSON.stringify(list) });
      return run('check-tokens.mjs', `--exceptions=${join(folder, 'list.json')}`, folder);
    };
    const one = { files: 'a\\.tsx$', value: '13px', reason: 'A test.' };

    it('lets stay what it names, and nothing else', () => {
      const list = { allowed: [one], stillToRebuild: [] };
      expect(check({ 'a.tsx': wide }, list).status).toBe(0);
      expect(check({ 'a.tsx': wide, 'b.tsx': wide }, list).stderr).toContain('b.tsx:1: raw size');
      expect(check({ 'a.tsx': `${wide}<p className="w-[14px]" />` }, list).status).toBe(1);
    });

    it('fails on an exception without a reason, and on one that nothing needs', () => {
      const allowed = [{ ...one, reason: '' }];
      const without = check({ 'a.tsx': wide }, { allowed, stillToRebuild: [] });
      expect(without.stderr).toContain('no reason');
      expect(without.status).toBe(1);
      const idle = check({ 'b.tsx': '' }, { allowed: [one], stillToRebuild: [] });
      expect(idle.stderr).toContain('not needed any more');
      expect(idle.status).toBe(1);
    });

    it('fails on a file still to rebuild in which nothing is found', () => {
      const result = check({ 'b.tsx': '' }, { allowed: [], stillToRebuild: ['b.tsx'] });
      expect(result.stderr).toContain('nothing left to rebuild: b.tsx');
      expect(result.status).toBe(1);
    });
  });

  it('the exceptions have a reason each, are all needed, and the list to rebuild is said', () => {
    const result = run('check-tokens.mjs');
    expect(result.stderr).toBe('');
    const { stillToRebuild } = JSON.parse(
      readFileSync(new URL('token-exceptions.json', import.meta.url), 'utf8'),
    );
    if (stillToRebuild.length) {
      expect(result.stdout).toMatch(
        new RegExp(`still to rebuild: \\d+ raw values in ${stillToRebuild.length} files`),
      );
    }
    for (const file of stillToRebuild) expect(result.stdout).toContain(file);
  });

  it('fails on a class of a spacing step that the theme does not have', () => {
    const result = run('check-tokens.mjs', folderWith({ 'a.tsx': '\n<p className="gap-9" />\n' }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('a.tsx:2: no spacing step "gap-9"');
  });

  it('knows the steps that the sources use, zero among them', () => {
    const text = '<p className="inset-0 min-w-0 p-4 w-1/2 -mt-1" />\n';
    expect(run('check-tokens.mjs', folderWith({ 'a.tsx': text })).status).toBe(0);
  });

  it('passes on a clean folder and leaves tokens.css alone', () => {
    const folder = folderWith({
      'a.css': '.a { color: var(--color-text); }\n',
      'tokens.css': ':root { --color-text: #fff; --space: 12px; }\n',
    });
    expect(run('check-tokens.mjs', folder).status).toBe(0);
  });
});

function project(license) {
  const lock = {
    packages: {
      '': { devDependencies: { tool: '1.0.0' } },
      'node_modules/tool': { version: '1.0.0', license: 'MIT', dependencies: { deep: '1.0.0' } },
      'node_modules/deep': { version: '1.0.0' },
    },
  };
  return folderWith({
    'package-lock.json': JSON.stringify(lock),
    'node_modules/tool/package.json': JSON.stringify({ license: 'MIT' }),
    'node_modules/deep/package.json': JSON.stringify(license ? { license } : {}),
  });
}

describe('check-licences', () => {
  it('fails on a GPL dependency and names what brings it', () => {
    const result = run('check-licences.mjs', project('GPL-3.0'));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('deep@1.0.0: GPL-3.0 (brought by: tool)');
  });

  it('passes on MIT', () => {
    expect(run('check-licences.mjs', project('MIT')).status).toBe(0);
  });

  it('fails on a missing licence', () => {
    expect(run('check-licences.mjs', project()).status).toBe(1);
  });

  // A project whose build takes one module, with "tool" (GPL-3.0 through "deep") beside it.
  const tooled = (tools, main = 'export const a = 1;') => {
    const folder = project('GPL-3.0');
    const put = (name, text) => {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    };
    put('node_modules/deep/index.js', 'export const d = 2;');
    put('node_modules/deep/deep.css', '.deep { display: block }');
    put('index.html', '<script type="module" src="/main.js"></script>');
    put('main.js', main);
    put('own.css', "@import 'deep/deep.css';");
    put('vite.config.mjs', 'export default {};');
    put('scripts/licence-tools.json', JSON.stringify({ builds: ['vite.config.mjs'], tools }));
    return folder;
  };
  const gpl = { licence: 'GPL-3.0', reason: 'only a test' };

  it('passes on a named tool that the build does not take', () => {
    expect(run('check-licences.mjs', tooled({ deep: gpl }))).toMatchObject({ status: 0 });
  });

  it.each([
    ['is not named', {}, 'deep@1.0.0: GPL-3.0'],
    ['has another licence', { deep: { ...gpl, licence: 'MPL-2.0' } }, 'not installed with'],
    ['has no reason', { deep: { licence: 'GPL-3.0' } }, 'needs a licence and a reason'],
    ['is gone', { deep: gpl, gone: gpl }, 'gone: not installed'],
  ])('fails when a tool %s', (_, tools, words) => {
    const result = run('check-licences.mjs', tooled(tools));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(words);
  });

  // A second copy of the name, with a licence the list does not give it.
  it('fails when one copy of a named tool changes its licence', () => {
    const folder = tooled({ deep: gpl });
    const lock = JSON.parse(readFileSync(join(folder, 'package-lock.json'), 'utf8'));
    lock.packages['node_modules/tool/node_modules/deep'] = {
      version: '2.0.0',
      license: 'AGPL-3.0',
    };
    writeFileSync(join(folder, 'package-lock.json'), JSON.stringify(lock));
    const result = run('check-licences.mjs', folder);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('deep@2.0.0: AGPL-3.0');
  });

  it.each([
    ['a module', "import { d } from 'deep/index.js'; console.log(d);"],
    ['a style sheet', "import 'deep/deep.css';"],
    ['a sheet that one of our sheets imports', "import './own.css';"],
  ])('fails when %s of a named tool is in the build', (_, main) => {
    const result = run('check-licences.mjs', tooled({ deep: gpl }, main));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('deep: a file of it is in what vite build writes');
  });

  it.each([
    ['(MIT OR GPL-3.0)', true],
    ['MIT AND GPL-3.0', false],
    ['MIT AND (ISC OR GPL-3.0)', true],
    ['SEE LICENSE IN LICENSE', false],
    ['MIT and ISC', true],
    ['MIT and GPL-3.0', false],
    ['MIT or GPL-3.0', true],
    ['MIT And ISC', false],
  ])('reads %s', (expression, expected) => {
    expect(isAllowed(expression)).toBe(expected);
  });
});

describe('gen:api', () => {
  it('produces types from a sample description', () => {
    const empty = 'openapi: 3.1.0\ninfo: { title: t, version: 0.0.0 }\npaths: {}\n';
    const sample = `openapi: 3.1.0
info: { title: sample, version: 0.0.0 }
paths:
  /things:
    get:
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                required: [name]
                properties:
                  name: { type: string }
`;
    const from = folderWith({
      'heimdall.yaml': sample,
      'odin.yaml': empty,
      'huginn.yaml': empty,
      'saga.yaml': empty,
      'muninn.yaml': empty,
    });
    const to = folderWith({});
    const result = run('gen-api.mjs', from, to);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const types = readFileSync(join(to, 'heimdall.ts'), 'utf8');
    expect(types).toContain('"/things"');
    expect(types).toContain('name: string;');
  });

  it('GeneratedTypesUpToDate: fails when a generated file differs from its description', () => {
    const empty = 'openapi: 3.1.0\ninfo: { title: t, version: 0.0.0 }\npaths: {}\n';
    const names = ['heimdall', 'odin', 'huginn', 'saga', 'muninn'];
    const from = folderWith(Object.fromEntries(names.map((n) => [`${n}.yaml`, empty])));
    const to = folderWith({});
    expect(run('gen-api.mjs', from, to).status).toBe(0);
    expect(run('gen-api.mjs', '--check', from, to).status).toBe(0);
    writeFileSync(join(to, 'odin.ts'), 'export {};\n');
    const result = run('gen-api.mjs', '--check', from, to);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('odin.ts does not match');
    expect(readFileSync(join(to, 'odin.ts'), 'utf8')).toBe('export {};\n');
  });
});
