import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../../../', import.meta.url));

test('lint refuses a word written in a page', async () => {
  const eslint = new ESLint({ cwd: root });
  const count = async (body: string) => {
    const [result] = await eslint.lintText(`export const X = () => ${body};\n`, {
      filePath: `${root}apps/console/src/pages/X.tsx`,
    });
    return result?.messages.length;
  };
  for (const body of ['<p>Hello</p>', "<p>{'Hello'}</p>", '<p>{`a ${1}`}</p>', '<>Hello</>']) {
    expect(await count(body), body).toBe(1);
  }
  expect(await count("<p className=\"a\">{t('x')}{' '}</p>")).toBe(0);
}, 30_000);
