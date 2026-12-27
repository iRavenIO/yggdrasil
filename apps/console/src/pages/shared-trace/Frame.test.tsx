// @vitest-environment jsdom
import { Tabs } from '@iraven/odin-ui';
import { render, screen } from '@testing-library/react';
import { lazy } from 'react';
import type { ComponentType } from 'react';
import { I18nextProvider } from 'react-i18next';
import { expect, test, vi } from 'vitest';

import { i18n } from '../../i18n';
import { Frame, isShared } from './Frame';

const show = (Page: ComponentType) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Frame>
        <Page />
      </Frame>
    </I18nextProvider>,
  );

test('only the one address opens the page of a share link', () => {
  expect(isShared('/console/shared-trace')).toBe(true);
  expect(isShared('/console/shared-trace/')).toBe(true);
  expect(isShared('/console/traces/shared-trace')).toBe(false);
  expect(isShared('/console/prompts/x/shared-trace')).toBe(false);
});

test('a page whose script does not come says that the server is away', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  show(lazy(() => Promise.reject(new Error('no script'))));
  expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('page.sharedTrace.away'));
  expect(screen.getByRole('button', { name: i18n.t('common.retry') })).toBeTruthy();
});

test('the page takes the direction of the document', () => {
  document.documentElement.dir = 'rtl';
  show(() => <Tabs tabs={[{ id: 'a', label: 'First', content: 'one' }]} />);
  expect(document.querySelector('[dir]:not(html)')?.getAttribute('dir')).toBe('rtl');
  document.documentElement.dir = '';
});
