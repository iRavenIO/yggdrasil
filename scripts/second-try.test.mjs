import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const folder = mkdtempSync(join(tmpdir(), 'ygg-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const spec = (title, line, status) => ({
  title,
  file: 'e2e/a.spec.ts',
  line,
  tests: [{ status }],
});

// The shape of Playwright's JSON report: one suite per file, one more for each `describe`.
const report = (status) => ({
  errors: [],
  suites: [
    {
      title: 'e2e/a.spec.ts',
      specs: [spec('opens', 3, 'expected'), spec('is left out', 5, 'skipped')],
      suites: [{ title: 'the menu', specs: [spec('closes <dialog>', 9, status)] }],
    },
  ],
});

function summaryOf(text) {
  const file = join(folder, 'report.json');
  rmSync(file, { force: true });
  if (text !== undefined) writeFileSync(file, text);
  const script = fileURLToPath(new URL('second-try.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  expect(run.status).toBe(0);
  return run.stdout.trim();
}

describe('second-try', () => {
  it('says so when no test needed a second try', () => {
    expect(summaryOf(JSON.stringify(report('expected')))).toBe('No test needed a second try');
  });

  it('names a test that passed only at its second try', () => {
    expect(summaryOf(JSON.stringify(report('flaky')))).toBe(
      '### Passed only at the second try\n\n- e2e/a.spec.ts:9 › the menu › closes \\<dialog\\>',
    );
  });

  it('does not call a run with a failed test clean', () => {
    expect(summaryOf(JSON.stringify(report('unexpected')))).toMatch(
      /^No test passed only .*errors/,
    );
  });

  it('does not call a run with an error outside the tests clean', () => {
    const run = { ...report('expected'), errors: [{ message: 'boom' }] };
    expect(summaryOf(JSON.stringify(run))).toMatch(/^No test passed only .*errors/);
  });

  it('does not call a run without tests clean', () => {
    const run = { errors: [], suites: [] };
    expect(summaryOf(JSON.stringify(run))).toMatch(/^No test passed only .*errors/);
  });

  it('keeps the name of a test on one line', () => {
    const run = report('flaky');
    run.suites[0].suites[0].specs[0].title = 'first\r\n::error::boom';
    expect(summaryOf(JSON.stringify(run))).toMatch(/› first ::error::boom$/);
  });

  it.each(['{}', '[]', 'null'])('takes %s for no report', (text) => {
    expect(summaryOf(text)).toMatch(/^The tests left no report/);
  });

  it('says that it does not know without a report', () => {
    expect(summaryOf(undefined)).toMatch(/^The tests left no report/);
  });
});
