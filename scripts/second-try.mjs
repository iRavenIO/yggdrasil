// Names the browser tests that passed only at their second try, for the summary of a run.
// Takes the JSON report of Playwright and writes Markdown.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Every test of the report with its status: `expected`, `unexpected`, `flaky` or `skipped`. */
function testsOf(suite, path) {
  const own = (suite.specs ?? []).flatMap((spec) =>
    spec.tests.map((test) => ({
      status: test.status,
      name: [`${spec.file}:${spec.line}`, ...path, spec.title].join(' › '),
    })),
  );
  // A suite inside a file is a `describe`, and its title belongs to the name.
  return own.concat((suite.suites ?? []).flatMap((in_) => testsOf(in_, [...path, in_.title])));
}

const plain = (text) => text.replace(/[\\`*_[\]<>|~&]/g, '\\$&');

export function summary(report) {
  const tests = report.suites.flatMap((file) => testsOf(file, []));
  const second = tests.filter((test) => test.status === 'flaky');
  const failed = tests.filter((test) => test.status === 'unexpected').length;
  if (second.length) {
    const list = second.map((test) => `- ${plain(test.name)}`);
    return ['### Passed only at the second try', '', ...list].join('\n');
  }
  // A run that did not end well must not read like a clean one.
  if (failed || report.errors?.length || !tests.length) {
    return 'No test passed only at its second try. The run has errors: see the log of the tests.';
  }
  return 'No test needed a second try';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let report;
  try {
    report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  } catch {
    report = null;
  }
  console.log(
    report
      ? summary(report)
      : 'The tests left no report: it is not known whether one needed a second try.',
  );
}
