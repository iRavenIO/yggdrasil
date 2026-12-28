// The built console on the program of the container, signed in with a made-up session, against
// made-up answers. For tests of pages: it needs "npm run build" and Go, no stack.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Page } from '@playwright/test';

const here = fileURLToPath(new URL('.', import.meta.url));

export async function serveConsole() {
  const folder = mkdtempSync(join(tmpdir(), 'console-'));
  const program = join(folder, 'serve');
  const built = spawnSync('go', ['build', '-o', program, '.'], {
    cwd: join(here, '../../../serve'),
    env: { ...process.env, GOWORK: 'off' },
    encoding: 'utf8',
  });
  if (built.status !== 0) throw new Error(built.stderr);
  const flags = [`-files=${join(here, '../dist')}`, '-base=/console/'];
  const server: ChildProcess = spawn(program, [
    ...flags,
    '-listen=127.0.0.1:0',
    '-internal=127.0.0.1:0',
  ]);
  const origin = await new Promise<string>((resolve, reject) => {
    server.once('exit', (code) => reject(new Error(`serve ended with ${code}`)));
    server.stdout?.on('data', (line) => {
      const address = /"public":"([^"]+)"/.exec(String(line))?.[1];
      if (address) resolve(`http://${address}`);
    });
  });
  return {
    origin,
    stop: () => {
      server.kill('SIGTERM');
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Makes the page a signed-in user of the given role. The answers are looked up by path. What was
 * asked for and has no answer, or left the origin, is returned for the test to look at.
 */
export async function signIn(
  page: Page,
  origin: string,
  role: string,
  answers: Record<string, unknown>,
) {
  const unanswered: string[] = [];
  const access = `${part({ alg: 'ES256' })}.${part({ sub: 'usr_1', role })}.sig`;
  // Not in a frame: the preview of a mail may not touch storage.
  await page.addInitScript(() => {
    if (window === window.top) window.sessionStorage.setItem('odin.refresh', 'made-up');
  });
  // The pages keep room for a scroll bar (scrollbar-gutter in tokens.css). It is nothing where the bars
  // lie over the page, as on macOS, and 15 px elsewhere, also when they are hidden. The measures are
  // those without it, on every system. Adopted, since the policy of the pages refuses a style element.
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('html { scrollbar-gutter: auto !important }');
    document.adoptedStyleSheets.push(sheet);
  });
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      unanswered.push(url.href);
      return route.abort();
    }
    if (url.pathname === '/heimdall/token') {
      return route.fulfill({
        json: {
          access_token: access,
          token_type: 'Bearer',
          expires_in: 600,
          refresh_token: 'made-up',
        },
      });
    }
    if (!/^\/(odin|heimdall|muninn|huginn|saga)\//.test(url.pathname)) return route.continue();
    const answer = answers[url.pathname];
    if (answer !== undefined) return route.fulfill({ json: answer });
    unanswered.push(url.pathname);
    return route.fulfill({ status: 404, json: { error: { code: 'not_found', message: 'none' } } });
  });
  return unanswered;
}
