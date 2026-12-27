// Writes mail/colors.json: the colours of the mails, taken from tokens.css. A mail cannot read var(), so
// build-mail.mjs puts these values where a template says [[light.card]] or [[dark.card]].
// Usage: node scripts/gen-mail-colors.mjs   (mail.test.mjs fails when the file is not what this writes)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = [
  'background',
  'card',
  'border',
  'text',
  'text-muted',
  'link',
  'primary',
  'primary-text',
  'danger',
  'danger-subtle',
  'warning',
  'warning-subtle',
  'info',
  'info-subtle',
];
const BLOCKS = {
  light: /^:root,\s*\[data-theme='light'\]\s*\{([^}]*)\}/m,
  dark: /^\[data-theme='dark'\]\s*\{([^}]*)\}/m,
};

export function mailColors(
  tokens = readFileSync(join(root, 'packages/ui/src/tokens.css'), 'utf8'),
) {
  const of = ([theme, block]) => {
    const values = block.exec(tokens)?.[1] ?? '';
    const pairs = NAMES.map((name) => {
      const value = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6});`).exec(values)?.[1];
      if (!value) throw new Error(`tokens.css has no --color-${name} as #rrggbb in ${theme}`);
      return [name, value];
    });
    return [theme, Object.fromEntries(pairs)];
  };
  return Object.fromEntries(Object.entries(BLOCKS).map(of));
}

export const written = () => `${JSON.stringify(mailColors(), null, 2)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(root, 'mail/colors.json'), written());
  console.log('gen-mail-colors: done');
}
