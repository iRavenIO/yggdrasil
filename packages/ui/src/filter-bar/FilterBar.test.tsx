// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FilterBar } from './FilterBar';
import { useUrlFilters, type FilterDef } from './filters';

type Filters = Record<string, unknown>;
const options = [{ value: 'a', label: 'Alpha' }];
const cases: [FilterDef['kind'], unknown, unknown][] = [
  ['text', 'two words & more=1', 'other'],
  ['select', 'a', 'b'],
  ['multi', ['a', 'b,c'], ['d']],
  [
    'date_range',
    { from: '2026-01-01', to: '2026-01-31' },
    { from: '2026-02-01', to: '2026-02-02' },
  ],
  ['number_range', { min: 0, max: 2.5 }, { max: 7 }],
  ['user', 'usr_1', 'usr_2'],
  ['group', 'grp_1', 'grp_2'],
  ['tags', ['prod', 'eu'], ['dev']],
];

beforeEach(() => window.history.replaceState(null, '', '/?tab=calls'));

function hook(defs: FilterDef[]) {
  const seen: { value: Filters; set: (next: Filters) => void } = { value: {}, set: () => {} };
  function Probe() {
    [seen.value, seen.set] = useUrlFilters<Filters>(defs);
    return null;
  }
  const view = render(
    <BrowserRouter>
      <Probe />
    </BrowserRouter>,
  );
  return { seen, view };
}
const go = (step: () => void) =>
  act(async () => {
    const moved = new Promise((done) => window.addEventListener('popstate', done, { once: true }));
    step();
    await moved;
  });

describe('useUrlFilters round trip', () => {
  it.each(cases)('%s, with back and forward', async (kind, one, two) => {
    const defs: FilterDef[] = [{ key: 'f', label: 'F', kind }];
    const { seen, view } = hook(defs);
    expect(seen.value).toEqual({});
    act(() => seen.set({ f: one }));
    expect(seen.value).toEqual({ f: one });
    act(() => seen.set({ f: two }));
    expect(seen.value).toEqual({ f: two });
    expect(window.location.search).toContain('tab=calls');
    await go(() => window.history.back());
    expect(seen.value).toEqual({ f: one });
    await go(() => window.history.forward());
    expect(seen.value).toEqual({ f: two });
    // A link that is opened afresh restores the filter.
    view.unmount();
    expect(hook(defs).seen.value).toEqual({ f: two });
  });

  it('clears a filter and makes no entry for the same value', async () => {
    const { seen } = hook([{ key: 'f', label: 'F', kind: 'multi' }]);
    act(() => seen.set({ f: ['a'] }));
    const length = window.history.length;
    act(() => seen.set({ f: ['a'] }));
    expect(window.history.length).toBe(length);
    act(() => seen.set({ f: [] }));
    expect(window.location.search).toBe('?tab=calls');
  });

  it('leaves out what cannot be read', () => {
    window.history.replaceState(null, '', '/?d.from=no&d.to=2026-01-01&n.min=abc&n.max=3');
    const { seen } = hook([
      { key: 'd', label: 'D', kind: 'date_range' },
      { key: 'n', label: 'N', kind: 'number_range' },
    ]);
    expect(seen.value).toEqual({ n: { max: 3 } });
  });
});

it('gives text and numbers on Enter or on leaving, and clears, by the keyboard', async () => {
  const changed = vi.fn();
  const defs: FilterDef[] = [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'cost', label: 'Cost', kind: 'number_range' },
    { key: 'status', label: 'Status', kind: 'select', options },
  ];
  const view = render(<FilterBar<Filters> defs={defs} value={{}} onChange={changed} />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('chat');
  expect(changed).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(changed).toHaveBeenLastCalledWith({ name: 'chat' });
  await user.tab();
  await user.keyboard('2');
  await user.tab();
  expect(changed).toHaveBeenLastCalledWith({ cost: { min: 2 } });
  await user.tab();
  await user.keyboard('{Enter}');
  await waitFor(() => expect(screen.getByRole('option', { name: 'Alpha' })).toBeTruthy());
  await user.keyboard('{ArrowDown}{Enter}');
  expect(changed).toHaveBeenLastCalledWith({ status: 'a' });

  view.rerender(<FilterBar<Filters> defs={defs} value={{ name: 'chat' }} onChange={changed} />);
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('chat');
  screen.getByRole('button', { name: 'Clear filters' }).focus();
  await user.keyboard('{Enter}');
  expect(changed).toHaveBeenLastCalledWith({
    name: undefined,
    cost: undefined,
    status: undefined,
  });
  const result = await axe.run(document.body, { rules: { region: { enabled: false } } });
  expect(result.violations.map((v) => v.id)).toEqual([]);
});

it('works with the hook, so that the address follows the bar', async () => {
  const defs: FilterDef[] = [{ key: 'name', label: 'Name', kind: 'text' }];
  function Page() {
    const [value, set] = useUrlFilters<Filters>(defs);
    return <FilterBar defs={defs} value={value} onChange={set} />;
  }
  render(
    <MemoryRouter initialEntries={['/?name=old']}>
      <Page />
    </MemoryRouter>,
  );
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
  expect(field.value).toBe('old');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(field.value).toBe('');
});

it('gives the words to the controls within, and each list its own words when it is empty', () => {
  const defs: FilterDef[] = [
    { key: 'model', label: 'Models', kind: 'tags', empty: 'Kein Modell' },
    { key: 'provider', label: 'Providers', kind: 'tags' },
    { key: 'status', label: 'Status', kind: 'select' },
    { key: 'many', label: 'Many', kind: 'multi' },
    { key: 'when', label: 'When', kind: 'date_range' },
  ];
  render(
    <FilterBar
      defs={defs}
      value={{}}
      onChange={() => {}}
      labels={{
        any: 'Alle',
        tags: { empty: 'Nichts' },
        multi: { none: 'Keine Wahl', placeholder: 'Bitte' },
        date: { example: () => 'Tage' },
      }}
    />,
  );
  for (const words of ['Kein Modell', 'Nichts', 'Alle', 'Keine Wahl', 'Bitte', 'Tage']) {
    expect(screen.getByText(words)).toBeTruthy();
  }
});

it('clearing by keyboard keeps the focus in the bar and is said', async () => {
  function Held() {
    const [value, setValue] = useState<Filters>({ names: ['one'], f: 'x' });
    const defs: FilterDef[] = [
      { key: 'names', label: 'Names', kind: 'tags' },
      { key: 'f', label: 'F', kind: 'text' },
    ];
    return (
      <FilterBar defs={defs} value={value} onChange={(next) => setValue({ ...value, ...next })} />
    );
  }
  render(<Held />);
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Clear filters' }).focus();
  await user.keyboard('{Enter}');
  expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Names' }));
  expect(screen.getByRole('status').textContent).toBe('Filters cleared');
  await user.keyboard('two{Enter}');
  expect(screen.getByRole('status').textContent).toBe('');
});
