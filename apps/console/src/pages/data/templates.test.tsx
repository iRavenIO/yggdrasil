// @vitest-environment jsdom
// The templates and their versions against a fake Muninn, in each state.
import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

const base = '/muninn/v1/admin/templates';
const version = (number: number, state: string, over: object = {}) => ({
  version: number,
  state,
  made_by: 'usr_1',
  made_at: '2026-12-01T00:00:00Z',
  activated_at: null,
  spaces_done: 0,
  spaces_failed: 0,
  revision: `rev-${number}`,
  steps: [{ step: 'folder', path: `f${number}` }],
  ...over,
});

let versions: ReturnType<typeof version>[];
let writes: { method: string; path: string; body: unknown }[];
let refuse: Partial<Record<string, () => Response>>;

const write = async ({ request }: { request: Request }) => {
  const text = await request.text();
  const path = new URL(request.url).pathname.replace(`${base}/tpl_1/`, '');
  writes.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined });
  const no = refuse[path.split('/').pop()!];
  if (no) return no();
  if (path.endsWith('try')) return json({ changes: [{ op: 'put', path: 'f2/.keep' }] });
  // As Muninn answers: a change and a publishing with another revision than the stored one write nothing.
  const draft = versions.find((one) => one.state === 'draft');
  const sent = text ? (JSON.parse(text) as { revision?: string; steps?: [] }) : {};
  if (sent.revision !== undefined && sent.revision !== draft?.revision)
    return failure(409, 'version_conflict', { revision: draft?.revision });
  if (path.endsWith('publish')) {
    versions = versions.map((one) => ({
      ...one,
      state: one === draft ? 'active' : one.state === 'active' ? 'past' : one.state,
    }));
    return json(versions[0]!);
  }
  if (request.method === 'PATCH' && draft) {
    Object.assign(draft, { steps: sent.steps, revision: draft.revision && `${draft.revision}+` });
    return json(draft);
  }
  return json(version(2, 'draft'));
};

beforeEach(() => {
  versions = [version(2, 'draft'), version(1, 'active')];
  writes = [];
  refuse = {};
  server.use(
    ...around(),
    http.get(at(base), () =>
      json({ templates: [{ id: 'tpl_1', name: 'Standard', for: 'user', is_default: true }] }),
    ),
    http.get(at(`${base}/tpl_1/versions`), () => json({ versions })),
    http.get(at(`${base}/tpl_1/versions/:n/failed`), () =>
      json({
        failed: [
          { user: 'usr_9', reason: 'unreadable' },
          { user: 'usr_8', reason: 'odd' },
        ],
      }),
    ),
    http.get(at('/muninn/v1/admin/spaces'), () =>
      json({
        spaces: ['usr_1', 'usr_2'].map((user) => ({ user, files: 1, bytes: 1, changed_at: null })),
        next_cursor: null,
      }),
    ),
    http.get(at('/odin/v1/settings/:name'), () => json({ value: 20 })),
    http.post(at(`${base}/tpl_1/*`), write),
    http.patch(at(`${base}/tpl_1/*`), write),
  );
});
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});

const open = (role = 'admin') => show(log, '/templates/tpl_1', role);
type User = Awaited<ReturnType<typeof open>>['user'];
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
async function tried(user: User) {
  await user.type(await screen.findByRole('textbox', { name: 'Space to try on' }), 'usr_1');
  await user.click(button('Try'));
  await screen.findByText('The try would make 1 change.');
}

describe('templates', () => {
  test('the list leads to the versions', async () => {
    await show(log, '/templates', 'admin');
    const link = await screen.findByRole('link', { name: 'Standard' });
    expect(link.getAttribute('href')).toBe('/console/templates/tpl_1');
  });

  test('a draft is published only after a try, with the number of spaces, asked once', async () => {
    const { user } = await open();
    await screen.findByRole('textbox', { name: 'Path of step 1' });
    expect(button('Publish').disabled).toBe(true);
    await tried(user);
    expect(
      screen.getByText(
        /every space made from this template. Users' spaces on the list now, of every template: 2\./,
      ),
    ).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Space to try on' }), '{Enter}');
    await user.type(screen.getByRole('textbox', { name: 'Path of step 1' }), '{Enter}');
    expect(writes.map((one) => one.path)).toEqual(['versions/2/try']);
    await accessible();
    await user.click(button('Publish'));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Publish now' }));
    await waitFor(() => expect(writes.at(-1)?.path).toBe('versions/2/publish'));
    expect(writes.at(-1)?.body).toEqual({ revision: 'rev-2' });
    // The published steps are not offered again, and a new draft is not yet tried.
    await screen.findByRole('button', { name: 'New draft' });
    expect(screen.queryByRole('button', { name: 'Save the draft' })).toBeNull();
    await user.click(button('New draft'));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Path of step 1' }).value).toBe(
      '',
    );
    expect(screen.queryByText(/The try would make/)).toBeNull();
  }, 60_000);

  const saves = (path: string) => {
    versions = versions.map((one) =>
      one.state === 'draft'
        ? { ...one, revision: 'rev-other', steps: [{ step: 'folder', path }] }
        : one,
    );
  };

  test("another member's draft is neither published unseen nor overwritten", async () => {
    const { user, client } = await open();
    await tried(user);
    await user.click(button('Publish'));
    await screen.findByRole('dialog');
    saves('theirs');
    await client.invalidateQueries();
    await screen.findByText(/no longer the one you began from/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('Publish').disabled).toBe(true);
    expect(button('Save the draft').disabled).toBe(true);
    const path = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Path of step 1' });
    expect(path().value).toBe('f2');
    await user.click(button('Show the stored draft and discard what I wrote'));
    expect(path().value).toBe('theirs');
    // The try was of another revision.
    expect(screen.queryByText(/The try would make/)).toBeNull();
    expect(writes.map((one) => one.path)).toEqual(['versions/2/try']);
  }, 60_000);

  test('a publishing of a draft that changed unseen is refused and asked about', async () => {
    const { user } = await open();
    await tried(user);
    saves('theirs');
    await user.click(button('Publish'));
    await user.click(await screen.findByRole('button', { name: 'Publish now' }));
    await screen.findByText(/Somebody else changed this draft/);
    await screen.findByText(/no longer the one you began from/);
    expect(versions[0]!.state).toBe('draft');
    await user.click(button('Keep what is on this page'));
    await user.click(button('Save the draft'));
    await waitFor(() =>
      expect(writes.at(-1)?.body).toEqual({
        steps: [{ step: 'folder', path: 'f2' }],
        revision: 'rev-other',
      }),
    );
  }, 60_000);

  test('what is typed is kept when the draft goes, and leaving asks', async () => {
    const { user, client } = await open();
    const path = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Path of step 1' });
    await user.type(path, 'mine');
    versions = [version(1, 'active')];
    await client.invalidateQueries();
    await screen.findByText(/published or removed meanwhile/);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Path of step 1' }).value).toBe(
      'f2mine',
    );
    await user.click(screen.getAllByRole('link', { name: 'Templates' }).at(-1)!);
    await screen.findByText('The draft is not saved. Leaving loses what you wrote.');
  }, 60_000);

  test('a server without revisions: saving works, publishing stays off and says why', async () => {
    versions = versions.map((one) => ({ ...one, revision: undefined }) as unknown as typeof one);
    const { user } = await open();
    await tried(user);
    screen.getByText(/does not say which draft it holds/);
    expect(button('Publish').disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'Path of step 1' }), 'x');
    await user.click(button('Save the draft'));
    await waitFor(() => expect(writes.at(-1)?.method).toBe('PATCH'));
    await waitFor(() => expect(button('Save the draft').disabled).toBe(true));
    expect(screen.queryByText(/The try would make/)).toBeNull();
    expect(button('Publish').disabled).toBe(true);
  }, 60_000);

  test('a correction of a waiting version takes its place', async () => {
    versions = [
      { ...version(3, 'draft'), corrects: 2 } as ReturnType<typeof version>,
      version(2, 'waiting'),
      version(1, 'active'),
    ];
    const { user } = await open();
    await tried(user);
    expect(button('Publish').disabled).toBe(false);
    await user.click(button('Publish'));
    await screen.findByText(/takes the place of version 2/);
  }, 60_000);

  test('a changed draft is saved and tried again before it can be published', async () => {
    const { user } = await open();
    await tried(user);
    await user.type(screen.getByRole('textbox', { name: 'Path of step 1' }), 'x');
    expect(button('Publish').disabled).toBe(true);
    await user.click(button('Save the draft'));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]).toMatchObject({
      method: 'PATCH',
      path: 'versions/2',
      body: { steps: [{ step: 'folder', path: 'f2x' }] },
    });
  }, 30_000);

  test('a refusal while it publishes is said, an unknown reason as it is', async () => {
    const { user } = await open();
    await tried(user);
    refuse['publish'] = () => failure(409, 'upgrade_running');
    await user.click(button('Publish'));
    await user.click(await screen.findByRole('button', { name: 'Publish now' }));
    await screen.findByText(/An earlier release may still run/);
    refuse['publish'] = () => failure(400, 'invalid_request', { step: 0, reason: 'brand_new' });
    await user.click(button('Publish'));
    await user.click(await screen.findByRole('button', { name: 'Publish now' }));
    await screen.findByText('Step 1: brand_new');
  }, 30_000);

  test('a version on its way shows the progress of the one before it, and the failed spaces', async () => {
    // The server counts on the version that spaces are being brought to.
    versions = [version(2, 'waiting'), version(1, 'active', { spaces_done: 1, spaces_failed: 2 })];
    const { user } = await open();
    await screen.findByText('Version 2 waits until every space has version 1: 1 of 3.');
    await screen.findByText('usr_9');
    screen.getByText(/The space cannot be read/);
    screen.getByText(/odd/);
    await user.click(button('Try the failed spaces again'));
    await user.click(button('Bring everyone up to date'));
    await screen.findByText(/The work has begun/);
    await waitFor(() =>
      expect(writes.map((one) => one.path)).toEqual(['versions/1/retry', 'catch-up']),
    );
  }, 30_000);

  test('a new draft is made where there is none', async () => {
    versions = [version(1, 'active')];
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: 'New draft' }));
    await user.type(screen.getByRole('textbox', { name: 'Path of step 1' }), 'docs');
    await user.click(button('Save the draft'));
    await waitFor(() =>
      expect(writes[0]).toMatchObject({
        method: 'POST',
        path: 'versions',
        body: { steps: [{ step: 'folder', path: 'docs' }] },
      }),
    );
  }, 30_000);

  test('with reading only, the versions are shown and nothing can be done', async () => {
    await open('reader');
    await screen.findByText('Version 2');
    for (const name of ['Publish', 'Save the draft', 'New draft', 'Bring everyone up to date']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(writes).toEqual([]);
  });
});
