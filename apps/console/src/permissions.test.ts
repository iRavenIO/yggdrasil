import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

import { ATTRIBUTE, can, leastRole, permissions } from './permissions';

type Table = Record<string, readonly string[]>;
const roles = ['owner', 'admin', 'developer', 'reader'];
const cells = (line: string) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());

/** Every row of every table of permissions.spec.md. */
function parse(markdown: string): Table {
  const result: Table = {};
  for (const line of markdown.split('\n')) {
    const [names = '', ...marks] = cells(line);
    let stem = '';
    for (const [, name = ''] of names.matchAll(/`([^`]+)`/g)) {
      // ".write" after "heimdall.users.create" means "heimdall.users.write".
      const full = name.startsWith('.') ? stem + name : name;
      stem = full.slice(0, full.lastIndexOf('.'));
      result[full] = roles.filter((_, i) => marks[i] === 'yes');
    }
  }
  return result;
}

const sorted = (table: Table) =>
  Object.fromEntries(Object.entries(table).map(([name, holders]) => [name, [...holders].sort()]));

test('the table of permissions equals permissions.spec.md', () => {
  const spec = parse(
    readFileSync(fileURLToPath(new URL('./permissions.spec.md', import.meta.url)), 'utf8'),
  );
  expect(Object.keys(spec).length).toBeGreaterThan(40);
  expect(sorted(permissions)).toEqual(sorted(spec));
});

test('a manager holds what the rights say, whole or for one thing, and nothing else', () => {
  const rights = [
    'heimdall.users.read',
    'odin.settings.write:odin.brand.name',
    `${ATTRIBUTE}:desk`,
  ];
  const may = (permission: string) => can('manager', permission, rights);
  expect(may('heimdall.users.read')).toBe(true);
  expect(may('odin.settings.write:odin.brand.name')).toBe(true);
  expect(may('odin.settings.read:odin.brand.name')).toBe(true);
  expect(may('odin.settings.read:*')).toBe(true);
  expect(may(`${ATTRIBUTE}:desk`)).toBe(true);
  for (const not of [
    'heimdall.users.write',
    'odin.settings.read',
    'odin.settings.write',
    'odin.settings.write:odin.brand.logo_url',
    'odin.documents.write:*',
    `${ATTRIBUTE}:plan`,
    'heimdall.members.write',
  ])
    expect(may(not), not).toBe(false);
  // The rights of a token mean nothing with another role.
  expect(can('reader', 'heimdall.users.write', ['heimdall.users.write'])).toBe(false);
  expect(can('admin', `${ATTRIBUTE}:desk`)).toBe(true);
  expect(can('reader', `${ATTRIBUTE}:desk`)).toBe(false);
  expect(can('reader', 'odin.settings.read:*')).toBe(true);
});

test('a role holds only what its row says', () => {
  expect(can('admin', 'heimdall.owner.transfer')).toBe(false);
  expect(can('owner', 'heimdall.owner.transfer')).toBe(true);
  expect(can('', 'heimdall.users.read')).toBe(false);
  expect(can('root', 'heimdall.users.read')).toBe(false);
  expect(can('owner', 'toString')).toBe(false);
});

test('the least role is named, also for two permissions', () => {
  expect(leastRole(['muninn.content.read'])).toBe('owner');
  expect(leastRole(['saga.export'])).toBe('admin');
  expect(leastRole(['saga.traces.read', 'huginn.route.override'])).toBe('developer');
  expect(leastRole(['heimdall.users.read'])).toBe('reader');
});
