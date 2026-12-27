// Runs the browser test when there is an installation to run against. Otherwise it says why not.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (!process.env.ODIN_BASE_URL) {
  console.log('e2e: SKIPPED, nothing was tested: ODIN_BASE_URL names no installation.');
  process.exit(0);
}

const run = spawnSync(
  'npx',
  ['playwright', 'test', 'apps/console/e2e/install.spec.ts', ...process.argv.slice(2)],
  { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'inherit' },
);
process.exit(run.status ?? 1);
