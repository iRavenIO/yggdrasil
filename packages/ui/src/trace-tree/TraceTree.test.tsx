// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { buildTree } from './nodes';
import { TraceTree } from './TraceTree';

const span = (id: string) => ({
  span: id,
  parent: '',
  kind: 'tool',
  name: id,
  at: 0,
  ms: 2,
  status: 'ok' as const,
  credits: 6132,
});
const root = buildTree(Array.from({ length: 40 }, (_, i) => span(`s${i}`)));

test('a time and a cost are each isolated, so that neither turns the other round', () => {
  render(<TraceTree root={buildTree([span('a')])} onSelect={() => {}} cost={(c) => `$${c}`} />);
  const values = [...screen.getByRole('treeitem').querySelectorAll('bdi')];
  expect(values.map((one) => one.textContent)).toEqual(['a', '2 ms', '$6132']);
});

test('an arrow at the end neither scrolls past it nor takes the focus later', async () => {
  const view = render(
    <>
      <TraceTree root={root} onSelect={() => {}} />
      <button type="button">elsewhere</button>
    </>,
  );
  const user = userEvent.setup();
  screen.getAllByRole('treeitem')[0]!.focus();
  await user.keyboard('{End}');
  const scroller = screen.getByRole('tree').parentElement!;
  const at = scroller.scrollTop;
  await user.keyboard('{ArrowDown}');
  expect(scroller.scrollTop).toBe(at);
  await user.click(screen.getByRole('button', { name: 'elsewhere' }));
  view.rerender(
    <>
      <TraceTree root={root} selected="s39" onSelect={() => {}} />
      <button type="button">elsewhere</button>
    </>,
  );
  expect(document.activeElement?.textContent).toBe('elsewhere');
});

test('every row carries its bar on one time axis, and says when it starts', () => {
  const step = (id: string, at: number, ms: number) => ({
    span: id,
    parent: '',
    kind: 'tool',
    name: id,
    at,
    ms,
    status: 'ok' as const,
    credits: 0,
    children: [],
  });
  const { container } = render(
    <TraceTree root={[step('a', 100, 50), step('b', 150, 150)]} onSelect={() => {}} />,
  );
  const bars = [...container.querySelectorAll<HTMLElement>('[data-bar]')];
  expect(bars.map((one) => [one.style.insetInlineStart, one.style.width])).toEqual([
    ['0%', '25%'],
    ['25%', '75%'],
  ]);
  expect(screen.getByRole('treeitem', { name: /b.*starts after 50 ms/ })).toBeTruthy();
});

test('the time that went on a try that failed is marked at the start of its bar', () => {
  const step = { span: 'a', parent: '', kind: 'call', name: 'a', at: 0, ms: 200, lost: 50 };
  const { container } = render(
    <TraceTree root={[{ ...step, status: 'ok', credits: 0, children: [] }]} onSelect={() => {}} />,
  );
  expect(container.querySelector<HTMLElement>('[data-lost]')?.style.width).toBe('25%');
});

test('a long name is cut and whole in its tooltip; the time and the cost are never what goes', () => {
  const long = 'a-name-that-is-longer-than-any-row-has-room-for';
  render(<TraceTree root={buildTree([{ ...span('a'), name: long }])} onSelect={() => {}} />);
  const [name, time, cost] = screen.getByRole('treeitem').querySelectorAll('bdi');
  expect(name!.title).toBe(long);
  expect(name!.className).toContain('truncate');
  for (const one of [time, cost]) {
    expect(one!.className).toContain('shrink-0');
    expect(one!.className).toContain('tabular-nums');
  }
});

test('says how many steps are seen, and shows all of them, also those in closed branches', async () => {
  const nested = buildTree([
    span('top'),
    ...Array.from({ length: 20 }, (_, i) => ({ ...span(`a${i}`), parent: 'top' })),
    ...Array.from({ length: 5 }, (_, i) => ({ ...span(`b${i}`), parent: 'a0' })),
  ]);
  render(<TraceTree root={nested} onSelect={() => {}} />);
  const user = userEvent.setup();
  expect(screen.getByText('16 of 26 steps')).toBeTruthy();
  const all = screen.getByRole('button', { name: 'Show all' });
  await user.click(all);
  expect(screen.getAllByRole('treeitem')).toHaveLength(26);
  expect(screen.queryByText('16 of 26 steps')).toBeNull();
  const fewer = screen.getByRole('button', { name: 'Show fewer' });
  expect(document.activeElement).toBe(fewer);
  await user.click(fewer);
  expect(screen.getByText('16 of 26 steps')).toBeTruthy();
});

test('a short list says nothing about a part', () => {
  render(<TraceTree root={buildTree([span('a'), span('b')])} onSelect={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
});
