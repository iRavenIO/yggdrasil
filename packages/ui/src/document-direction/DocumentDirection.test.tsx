// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';

import { Radio } from '../radio/Radio';
import { Slider } from '../slider/Slider';
import { Tabs } from '../tabs/Tabs';
import { DocumentDirection } from './DocumentDirection';

afterEach(() => document.documentElement.removeAttribute('dir'));

const tabs = [
  { id: 'a', label: 'First', content: 'one' },
  { id: 'b', label: 'Second', content: 'two' },
];

test('every component of Radix takes the direction of the document, also when it changes', async () => {
  document.documentElement.dir = 'rtl';
  render(
    <DocumentDirection>
      <Tabs tabs={tabs} />
      <Slider aria-label="Share" value={50} onValueChange={() => {}} />
      <Radio aria-label="Kind" options={[{ value: 'x', label: 'X' }]} />
    </DocumentDirection>,
  );
  const directed = () =>
    [...document.querySelectorAll('[dir]:not(html)')].map((one) => one.getAttribute('dir'));
  expect(directed()).toHaveLength(3);
  expect(new Set(directed())).toEqual(new Set(['rtl']));
  // In a language written from the right, the arrow to the left goes forward.
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name: 'First' }));
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByRole('tab', { name: 'Second' }).getAttribute('aria-selected')).toBe('true');
  await act(async () => {
    document.documentElement.dir = 'ltr';
    await Promise.resolve();
  });
  expect(new Set(directed())).toEqual(new Set(['ltr']));
});
