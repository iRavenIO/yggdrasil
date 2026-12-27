// What strangers wrote, before it is shown, saved under or put into a statement.
import { expect, test } from 'vitest';

import { bytes, cut, fileName, plain, quoted, split } from './names';

test('signs that hide or turn a text round are shown', () => {
  expect(plain('invoice\u202Efdp.exe')).toBe('invoice[U+202E]fdp.exe');
  expect(plain('a\u0000b\nc\u007F')).toBe('a[U+0000]b[U+000A]c[U+007F]');
  expect(plain('\u2066x\u2069\uFEFF\u200B')).toBe('[U+2066]x[U+2069][U+FEFF][U+200B]');
  // The joiners belong to the spelling of Persian and to emoji.
  expect(plain('می\u200Cخواهم 👩\u200D💻')).toBe('می\u200Cخواهم 👩\u200D💻');
  expect(plain('<b>x</b> $t(common.copy) {{name}}')).toBe('<b>x</b> $t(common.copy) {{name}}');
});

test('a long text is cut between whole characters', () => {
  expect(cut('abc', 3)).toBe('abc');
  expect(cut('abcd', 3)).toBe('abc…');
  expect(cut('ab😀d', 3)).toBe('ab…');
  expect(cut('😀😀', 2)).toBe('😀…');
});

test.each([
  ['notes/plan.md', 'plan.md'],
  ['a/../../etc/passwd', 'passwd'],
  ['x\\..\\y:z|"<>?*.txt', 'x_.._y_z______.txt'],
  ['invoice\u202Efdp.exe', 'invoicefdp.exe'],
  ['a/\u0000\n.md', 'md'],
  ['.bashrc', 'bashrc'],
  ['..', 'fil_1'],
  ['a/   ', 'fil_1'],
  ['name. . ', 'name'],
  ['CON.txt', '_CON.txt'],
  ['nul', '_nul'],
  ['__proto__', '__proto__'],
])('the name of a download of %j is %j', (path, name) => {
  expect(fileName(path, 'fil_1')).toBe(name);
});

test('a very long name of a download keeps its ending', () => {
  const name = fileName(`${'n'.repeat(400)}.sqlite`, 'fil_1');
  expect(name).toHaveLength(150);
  expect(name.endsWith('n.sqlite')).toBe(true);
  // An ending that is the whole name is no ending.
  expect(fileName(`a.${'e'.repeat(400)}`, 'fil_1')).toHaveLength(150);
});

test('a name in a statement cannot end its quotes', () => {
  expect(quoted('plain')).toBe('"plain"');
  expect(quoted('a"; DROP TABLE x; --')).toBe('"a""; DROP TABLE x; --"');
});

test('a path is shown from the last whole folder of the place on', () => {
  expect(split('notes/2026/plan.md', '')).toEqual({
    folder: 'notes/',
    between: '2026/',
    name: 'plan.md',
    opens: 'notes/',
  });
  expect(split('notes/2026/plan.md', 'notes/')).toEqual({
    folder: '2026/',
    between: '',
    name: 'plan.md',
    opens: 'notes/2026/',
  });
  // "no" is the beginning of a name, not a folder.
  expect(split('notes/plan.md', 'no')).toEqual({
    folder: 'notes/',
    between: '',
    name: 'plan.md',
    opens: 'notes/',
  });
  expect(split('notes/plan.md', 'notes/pl')).toEqual({
    folder: '',
    between: '',
    name: 'plan.md',
    opens: '',
  });
});

test('sizes are said in one unit', () => {
  expect(bytes(0, 'en')).toBe('0 bytes');
  expect(bytes(1, 'en')).toBe('1 byte');
  expect(bytes(999, 'en')).toBe('999 bytes');
  expect(bytes(262_144, 'en')).toBe('262.1 kB');
  expect(bytes(1_073_741_824, 'en')).toBe('1.1 GB');
});
