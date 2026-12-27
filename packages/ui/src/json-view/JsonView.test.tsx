// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { format, MAX_SHOWN } from './format';
import { JsonView } from './JsonView';

test('writes JSON over several lines, and a text that is not JSON as it is', () => {
  const view = render(<JsonView value='{"a":[1,"b"]}' />);
  expect(screen.getByRole('group').textContent).toBe('{\n  "a": [\n    1,\n    "b"\n  ]\n}');
  view.rerender(<JsonView value="<img src=x onerror=alert(1)>" />);
  expect(screen.getByRole('group').textContent).toBe('<img src=x onerror=alert(1)>');
  expect(document.querySelector('img')).toBeNull();
});

test('a very deep value is written without recursion and not to its end', () => {
  const deep = `${'['.repeat(200_000)}${']'.repeat(200_000)}`;
  render(<JsonView value={deep} />);
  expect(screen.getByRole('group').textContent).toContain('[...]');
  expect(screen.getByText('Only the first part is shown.')).toBeTruthy();
});

test('a huge value is written only in part', () => {
  const wide = format(Array.from({ length: 1_000_000 }, () => 'abc'));
  expect(wide.cut).toBe(true);
  expect(wide.text.length).toBeLessThan(MAX_SHOWN + 100);
  expect(format('y'.repeat(1_000_000)).text.length).toBeLessThan(MAX_SHOWN + 100);
});
