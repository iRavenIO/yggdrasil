// @vitest-environment jsdom
// The pages that stand where something went wrong: what happened, and one way on.
import { render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { i18n } from '../i18n';
import { heimdall } from '../test/fake';
import { around, show } from '../test/render';
import { Crashed } from './Crashed';

const { server, log } = heimdall();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());
afterEach(() => {
  server.resetHandlers();
  window.sessionStorage.clear();
});

const home = () => screen.getByRole('link', { name: 'Go to the overview' });

describe('failure pages', () => {
  test('an address that does not exist', async () => {
    server.use(...around());
    await show(log, '/no/such', 'owner');
    await screen.findByRole('heading', { level: 1, name: 'There is no such page' });
    screen.getByText(/The address may be mistyped/);
    home();
  });

  test('a page the role may not open', async () => {
    server.use(...around());
    await show(log, '/keys', 'none');
    await screen.findByRole('heading', { level: 1, name: 'You may not open this page' });
    home();
  });

  test('a page that breaks while it is drawn', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    const Broken = () => {
      throw new Error('boom');
    };
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <Crashed reload={reload} /> },
    ]);
    render(
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    await screen.findByRole('heading', { level: 1, name: 'This page stopped working' });
    expect(screen.queryByText(/boom/)).toBeNull();
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(reload).toHaveBeenCalled();
    quiet.mockRestore();
  });
});
