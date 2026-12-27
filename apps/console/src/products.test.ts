// @vitest-environment jsdom
// Each page of the table says which products it needs. This reads what the module of each page really
// asks for, and compares. What a page asks of another product is a part of it that is left out when
// that product is off (shell/products.test.tsx shows that no request is made).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';

import { isBuilt, pages } from './router';

const root = resolve(process.cwd(), 'apps/console/src');

interface Module {
  imports: Map<string, [string, string]>;
  declared: Map<string, ts.Node>;
}

const modules = new Map<string, Module>();

function fileOf(from: string, name: string) {
  if (!name.startsWith('.')) return undefined;
  const base = resolve(dirname(from), name);
  return ['.ts', '.tsx', ''].map((end) => base + end).find((one) => isFile(one));
}
const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

function read(file: string): Module {
  const known = modules.get(file);
  if (known) return known;
  const made: Module = { imports: new Map(), declared: new Map() };
  modules.set(file, made);
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  for (const one of source.statements) {
    if (ts.isImportDeclaration(one)) {
      const target = fileOf(file, (one.moduleSpecifier as ts.StringLiteral).text);
      const clause = one.importClause;
      if (!target || !clause) continue;
      if (clause.name) made.imports.set(clause.name.text, [target, 'default']);
      const named = clause.namedBindings;
      if (named && ts.isNamedImports(named))
        for (const each of named.elements)
          made.imports.set(each.name.text, [target, (each.propertyName ?? each.name).text]);
    } else if (ts.isInterfaceDeclaration(one) || ts.isTypeAliasDeclaration(one)) {
      continue;
    } else if (ts.isVariableStatement(one)) {
      for (const each of one.declarationList.declarations)
        made.declared.set(each.name.getText(), each);
    } else if (ts.isFunctionDeclaration(one) && one.name) {
      made.declared.set(one.name.text, one);
      if (one.modifiers?.some((each) => each.kind === ts.SyntaxKind.DefaultKeyword))
        made.declared.set('default', one);
    }
  }
  return made;
}

/** The products whose paths stand in this declaration or in what it uses. */
function walk(file: string, name: string, seen: Set<string>, found: Set<string>) {
  if (seen.has(`${file}#${name}`)) return;
  seen.add(`${file}#${name}`);
  const { imports, declared } = read(file);
  const start = declared.get(name);
  if (!start) {
    const from = imports.get(name);
    if (from) walk(from[0], from[1], seen, found);
    return;
  }
  const visit = (node: ts.Node) => {
    if (ts.isTypeNode(node)) return;
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) {
      const product = /^\/(huginn|saga|muninn)\/v1/.exec(node.text)?.[1];
      if (product) found.add(product);
    }
    if (ts.isIdentifier(node) && node.text !== name) {
      if (declared.has(node.text)) walk(file, node.text, seen, found);
      const from = imports.get(node.text);
      if (from) walk(from[0], from[1], seen, found);
    }
    ts.forEachChild(node, visit);
  };
  visit(start);
}

// What a page asks of a product that it does not need: names of objects (useNameOf), the figures and
// links of another product. Each of these is left out when the product is off.
const parts: Record<string, string[]> = {
  'home/Overview': ['huginn'],
  'start/Start': ['saga'],
  'access/Members': ['huginn'],
  'access/Users': ['huginn'],
  'access/Groups': ['huginn', 'muninn'],
  'traces/Live': ['huginn'],
  'traces/Traces': ['huginn'],
  'traces/Sessions': ['huginn'],
  'trace/Trace': ['huginn'],
  'quality/Prompts': ['huginn'],
  'data/Space': ['huginn'],
  'data/Shared': ['huginn'],
  'data/Spaces': ['huginn'],
  'platform/Events': ['huginn'],
  'platform/Alerts': ['huginn'],
  'platform/Documents': ['huginn'],
};

const fileOfPage = (load: unknown) => /pages\/(\w+\/\w+)/.exec(String(load))?.[1];

describe('the products of the pages', () => {
  const built = pages.filter(isBuilt);

  test.each(built.map((row) => [row.path, row] as const))('%s', (_, row) => {
    const name = fileOfPage(row.page);
    expect(name).toBeDefined();
    const found = new Set<string>();
    walk(join(root, 'pages', `${name}.tsx`), 'default', new Set(), found);
    // The portal and the settings of one product are not told by a path.
    const needed = row.products.filter((one) => one !== 'draupnir');
    for (const product of needed) expect([...found]).toContain(product);
    expect([...found].filter((one) => !needed.some((each) => each === one)).sort()).toEqual(
      parts[name!] ?? [],
    );
  });
});
