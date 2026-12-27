// @vitest-environment jsdom
// A note as it will read. Nothing of it becomes markup, a link or a picture.
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Preview } from './Preview';
import { I18nextProvider } from 'react-i18next';
import { i18n } from '../../i18n';

const shown = (text: string) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Preview text={text} />
    </I18nextProvider>,
  ).container;

test('headings, lists, quotes, code and emphasis', () => {
  const at = shown(
    [
      '# One',
      '',
      'A **bold** and *soft* word, `a*b*`',
      'on two lines.',
      '- first',
      '- second',
      '',
      '1. counted',
      '',
      '> said',
      '',
      '```js',
      '# no heading',
      '<b>',
      '```',
    ].join('\n'),
  );
  // Under the headings of the page, so that none of them is the page's own.
  expect(screen.getByRole('heading', { name: 'One' }).tagName).toBe('H4');
  expect(at.querySelector('strong')!.textContent).toBe('bold');
  expect(at.querySelector('em')!.textContent).toBe('soft');
  expect(at.querySelector('p code')!.textContent).toBe('a*b*');
  expect([...at.querySelectorAll('ul li')].map((one) => one.textContent)).toEqual([
    'first',
    'second',
  ]);
  expect(at.querySelector('ol li')!.textContent).toBe('counted');
  expect(at.querySelector('blockquote')!.textContent).toBe('said');
  expect(at.querySelector('pre')!.textContent).toBe('# no heading\n<b>');
});

test('no markup, no link and no picture of the note works', () => {
  const at = shown(
    [
      '<script>alert(1)</script> <a href="https://evil.test">x</a>',
      '',
      '[here](https://evil.test/?a=1) ![pic](https://evil.test/p.png) [[plan|the plan]] <https://evil.test>',
      '',
      '[x](javascript:alert(1))',
    ].join('\n'),
  );
  expect(at.querySelector('script, a, img, iframe, [style], [onerror]')).toBeNull();
  expect(at.textContent).toContain('here (https://evil.test/?a=1)');
  expect(at.textContent).toContain('<script>alert(1)</script>');
});

test('signs that turn the text round are shown, and the front matter as written', () => {
  const at = shown('---\ntitle: x\n---\nabc\u202Edef');
  expect(at.querySelector('pre')!.textContent).toBe('title: x');
  expect(at.textContent).toContain('abc[U+202E]def');
});

test('a long note is cut, and says so', () => {
  const at = shown(Array.from({ length: 3_000 }, (_, n) => `line ${n}\n`).join('\n'));
  expect(at.querySelectorAll('p').length).toBeLessThan(1_100);
  screen.getByText(/The preview ends here/);
});

test('headings go down one step at a time, whatever the note does', () => {
  const at = shown('### deep\n\n# top\n\n###### deepest');
  expect([...at.querySelectorAll('h4, h5, h6')].map((one) => one.tagName)).toEqual([
    'H4',
    'H4',
    'H5',
  ]);
});

test('texts made to be slow come to an end', () => {
  // A rule that looks back would take hours for these.
  for (const text of [
    '*'.repeat(200_000),
    '[a]('.repeat(50_000),
    '`'.repeat(100_001) + '**a'.repeat(30_000),
    '> '.repeat(100_000),
    '['.repeat(200_000),
  ]) {
    expect(shown(text).textContent).not.toBe('');
  }
});
