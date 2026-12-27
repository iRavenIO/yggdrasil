// The built pages on the program of the container, with made-up answers of the API: no page asks
// another origin for anything. It needs "npm run build" and Go, no stack.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const here = fileURLToPath(new URL('.', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'origin-'));
let server: ChildProcess;
let origin = '';

test.beforeAll(async () => {
  const program = join(folder, 'serve');
  const built = spawnSync('go', ['build', '-o', program, '.'], {
    cwd: join(here, '../../../serve'),
    env: { ...process.env, GOWORK: 'off' },
    encoding: 'utf8',
  });
  expect(built.status, built.stderr).toBe(0);
  const flags = [`-files=${join(here, '../dist')}`, '-base=/console/'];
  server = spawn(program, [...flags, '-listen=127.0.0.1:0', '-internal=127.0.0.1:0']);
  origin = await new Promise((resolve, reject) => {
    server.once('exit', (code) => reject(new Error(`serve ended with ${code}`)));
    server.stdout?.on('data', (line) => {
      const address = /"public":"([^"]+)"/.exec(String(line))?.[1];
      if (address) resolve(`http://${address}`);
    });
  });
});

test.afterAll(() => {
  server?.kill('SIGTERM');
  rmSync(folder, { recursive: true, force: true });
});

const brand = { name: 'Made up', logo_url: '' };

const pages: { path: string; state: string; shows: RegExp }[] = [
  { path: '/console/', state: 'fresh', shows: /Setup code/ },
  { path: '/console/traces', state: 'fresh', shows: /Setup code/ },
];

for (const { path, state, shows } of pages) {
  test(`${path} asks no other origin`, async ({ page }) => {
    const outside: string[] = [];
    // What the content policy stops is never a request, so the breaks of it are listened for too.
    await page.exposeFunction('broke', (what: string) => outside.push(what));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        const { broke } = window as unknown as { broke: (what: string) => void };
        broke(`${event.violatedDirective} ${event.blockedURI}`);
      });
    });
    const answers: Record<string, unknown> = {
      '/odin/v1/install': { state, steps: [] },
      '/odin/v1/brand': brand,
      '/odin/v1/portal': {},
    };
    await page.context().route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        outside.push(url.href);
        return route.abort();
      }
      if (/^\/(odin|heimdall|muninn|huginn|saga)\//.test(url.pathname)) {
        const answer = answers[url.pathname];
        return answer
          ? route.fulfill({ json: answer })
          : route.fulfill({ status: 404, json: { error: { code: 'not_found', message: 'none' } } });
      }
      return route.continue();
    });
    const faults: string[] = [];
    page.on('pageerror', (error) => faults.push(error.message));

    await page.goto(`${origin}${path}`);
    // The page itself is there, so that an empty one cannot pass.
    await expect(page.getByText(shows).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(outside).toEqual([]);
    expect(faults).toEqual([]);
  });
}
