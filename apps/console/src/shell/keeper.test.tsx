// @vitest-environment jsdom
// The one question before typed text is thrown away, for forms that stand in a page.
import { DialogWords } from '@iraven/odin-ui';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { expect, test } from 'vitest';

import { i18n } from '../i18n';
import { PathForm } from '../pages/data/PathForm';
import { holdsText, saved } from './held';
import { Keeper } from './Keeper';

function Page() {
  const [open, setOpen] = useState(true);
  return (
    <main>
      {open ? (
        <PathForm
          initial=""
          help="help"
          action="Make"
          busy={false}
          error={undefined}
          onSend={() => {}}
          onCancel={() => setOpen(false)}
        />
      ) : (
        <p>closed</p>
      )}
      <Link to="/other">away</Link>
    </main>
  );
}

function show() {
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <>
          <Keeper />
          <Page />
        </>
      ),
    },
    { path: '/other', element: <p>elsewhere</p> },
  ]);
  render(
    <I18nextProvider i18n={i18n}>
      <DialogWords value={{ text: 'not saved', stay: 'stay', leave: 'leave' }}>
        <RouterProvider router={router} />
      </DialogWords>
    </I18nextProvider>,
  );
  return userEvent.setup();
}

const say = (key: 'change.stay' | 'change.leave' | 'common.cancel') =>
  screen.getByRole('button', { name: i18n.t(key) });

test('Cancel of a form in a page asks before the typed path is thrown away', async () => {
  const user = show();
  await user.type(screen.getByRole('textbox'), 'notes/a.md');
  await user.click(say('common.cancel'));
  await user.click(say('change.stay'));
  expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('notes/a.md');
  await user.click(say('common.cancel'));
  await user.click(say('change.leave'));
  expect(screen.getByText('closed')).toBeTruthy();
});

test('leaving the page asks too, and not once the text is saved', async () => {
  const user = show();
  await user.type(screen.getByRole('textbox'), 'notes/a.md');
  await user.click(screen.getByRole('link', { name: 'away' }));
  await user.click(say('change.stay'));
  expect(screen.queryByText('elsewhere')).toBeNull();
  expect(holdsText()).toBe(true);
  // A press on a button of the form, and the server took it.
  await user.click(screen.getByRole('button', { name: 'Make' }));
  saved();
  await user.click(screen.getByRole('link', { name: 'away' }));
  expect(await screen.findByText('elsewhere')).toBeTruthy();
});

test('a part that is saved clears its mark, and what only tries in it does not', async () => {
  render(
    <div data-keeps>
      <input aria-label="address" />
      <button type="button">Save</button>
      <button type="button" data-stays>
        Test
      </button>
    </div>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox'), 'https://a.example.test');
  await user.click(screen.getByRole('button', { name: 'Test' }));
  saved();
  expect(holdsText()).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  saved();
  expect(holdsText()).toBe(false);
});
