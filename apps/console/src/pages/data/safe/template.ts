// What a template of a space holds, as far as a section of the safe is made from it: its folders and
// the columns of its tables, read from the CREATE TABLE statements.
import type { TemplateStep, ViewColumn } from '../../../api/hooks/muninn';

export interface Column {
  name: string;
  type: string;
}
export interface Table {
  file: string;
  table: string;
  columns: Column[];
}

/** Comments are taken out; what stands in quotes stays. */
const uncommented = (sql: string) =>
  sql.replace(
    /('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\])|--[^\n]*|\/\*[\s\S]*?\*\//g,
    '$1 ',
  );

/** The parts between the commas that stand in no bracket and no quotes. */
function parts(body: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let at = 0; at < body.length; at++) {
    const sign = body[at]!;
    if (quote) {
      if (sign === quote) quote = '';
    } else if (sign === "'" || sign === '"' || sign === '`') quote = sign;
    else if (sign === '[') quote = ']';
    else if (sign === '(') depth++;
    else if (sign === ')') depth--;
    else if (sign === ',' && depth === 0) {
      found.push(body.slice(from, at));
      from = at + 1;
    }
  }
  return [...found, body.slice(from)];
}

const name = '("(?:[^"]|"")+"|`[^`]+`|\\[[^\\]]+\\]|[^\\s("\'`\\[]+)';
const bare = (quoted: string) =>
  /^["`[]/.test(quoted) ? quoted.slice(1, -1).replaceAll('""', '"') : quoted;
const rules = /^(primary|foreign|unique|check|constraint)\b/i;
const column = new RegExp(`^${name}\\s*([\\s\\S]*)$`);
const created = new RegExp(
  `^\\s*create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?${name}\\s*\\(([\\s\\S]*)\\)[^)]*$`,
  'i',
);
const added = new RegExp(
  `^\\s*alter\\s+table\\s+${name}\\s+add\\s+(?:column\\s+)?([\\s\\S]+)$`,
  'i',
);

function columnOf(text: string): Column | undefined {
  const found = column.exec(text.trim());
  if (!found || rules.test(text.trim())) return undefined;
  return { name: bare(found[1]!), type: /^[a-z]+/i.exec(found[2]!)?.[0]?.toUpperCase() ?? '' };
}

/** The tables of the steps, in their order. */
export function tablesOf(steps: TemplateStep[]): Table[] {
  return steps.flatMap((step) => {
    if (step.step !== 'table') return [];
    const tables: Table[] = [];
    for (const statement of step.statements ?? []) {
      const sql = uncommented(statement).replace(/;\s*$/, '');
      const made = created.exec(sql);
      if (made) {
        const columns = parts(made[2]!).flatMap((one) => columnOf(one) ?? []);
        tables.push({ file: step.path, table: bare(made[1]!), columns });
        continue;
      }
      const more = added.exec(sql);
      if (!more) continue;
      const table = tables.find((one) => one.table === bare(more[1]!));
      const one = columnOf(more[2]!);
      if (table && one) table.columns.push(one);
    }
    return tables;
  });
}

export const foldersOf = (steps: TemplateStep[]) =>
  steps.filter((one) => one.step === 'folder').map((one) => one.path.replace(/\/$/, ''));

/** The input that a column of this type starts with. */
export const inputOf = (type: string): ViewColumn['input'] =>
  type.startsWith('BOOL')
    ? 'yes_no'
    : type.startsWith('DATE')
      ? 'date'
      : /INT|REAL|NUM|DEC|FLOA|DOUB/.test(type)
        ? 'number'
        : 'text';

/** A title made of a name: `my_contacts` reads "My contacts". */
export const titleOf = (path: string) => {
  const words = (path.split('/').pop() ?? path).replaceAll(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};
