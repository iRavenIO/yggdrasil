// @vitest-environment jsdom
// What the iRaven design adds to what the parts do.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BottomBar,
  Button,
  DataTable,
  Dialog,
  Drawer,
  Segmented,
  Sidebar,
  Skeleton,
  State,
  Steps,
  ToggleChip,
  type ColumnDef,
} from '../index';
import { mainButtons } from './one-main';
import { css } from './token-file';

const places = ['Overview', 'Traces', 'Models', 'Rules', 'Spending', 'People'].map((label) => ({
  id: label,
  label,
  href: `/${label}`,
}));
const groups = [{ id: 'all', items: places }];

describe('the rail', () => {
  afterEach(() => document.documentElement.style.removeProperty('--rail'));

  it('says the name of a place on focus, and each place has its name without it', async () => {
    document.documentElement.style.setProperty('--rail', '1');
    render(<Sidebar groups={groups} />);
    expect(screen.getByRole('link', { name: 'Overview' })).toBeTruthy();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.tab();
    expect((await screen.findByRole('tooltip')).textContent).toBe('Overview');
  });

  it('says it on hover', async () => {
    document.documentElement.style.setProperty('--rail', '1');
    render(<Sidebar groups={groups} />);
    await userEvent.hover(screen.getByRole('link', { name: 'Traces' }));
    expect((await screen.findByRole('tooltip')).textContent).toBe('Traces');
  });

  it('says nothing twice where the names are seen', async () => {
    render(<Sidebar groups={groups} />);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('Overview');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('is there from 760 to 899', () => {
    expect(css).toMatch(
      /@media \(min-width: 47\.5rem\) and \(width < 56\.25rem\) \{\s*:root \{\s*--rail: 1;/,
    );
  });
});

describe('the bar at the bottom', () => {
  const bar = () => screen.getByRole('navigation', { name: 'Shortcuts' });

  it('has at most five places, and "All" is always one of them', () => {
    const { rerender } = render(
      <BottomBar items={places} onSearch={() => {}}>
        x
      </BottomBar>,
    );
    const words = () =>
      within(bar())
        .getAllByRole('listitem')
        .map((one) => one.textContent);
    expect(words()).toEqual(['Overview', 'Traces', 'Models', 'Search', 'All']);
    rerender(<BottomBar items={places}>x</BottomBar>);
    expect(words()).toEqual(['Overview', 'Traces', 'Models', 'Rules', 'All']);
  });

  it('"All" opens every place, and Escape gives the focus back', async () => {
    render(
      <BottomBar items={places}>
        <Sidebar groups={groups} />
      </BottomBar>,
    );
    const all = screen.getByRole('button', { name: 'All' });
    await userEvent.click(all);
    const dialog = screen.getByRole('dialog', { name: 'All' });
    expect(within(dialog).getAllByRole('link')).toHaveLength(6);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(all);
  });
});

it.each([
  ['dialog', <Dialog key="a" title="A" defaultOpen />],
  ['drawer', <Drawer key="b" title="A" defaultOpen />],
])('a %s stands at the bottom of a phone and fills the width', (_name, part) => {
  render(part);
  const classes = screen.getByRole('dialog').className.split(' ');
  for (const one of ['max-md:mt-auto', 'max-md:mb-0', 'max-md:w-full', 'max-md:rounded-t-dialog']) {
    expect(classes).toContain(one);
  }
});

describe('the skeleton', () => {
  it('waits 400 ms before it is seen; the word is there at once', () => {
    expect(css).toMatch(/--motion-wait: appear [^;]* 400ms both;/);
    render(<Skeleton label="Loading the calls" />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Loading the calls');
    expect(status.className).toContain('animate-wait');
  });

  it('is there at once with Reduce Motion, and says in words what goes on', () => {
    expect(css.slice(css.indexOf('(prefers-reduced-motion: reduce)'))).toMatch(
      /--motion-wait: none;/,
    );
    render(<Skeleton />);
    expect(screen.getByText('Loading').className).toContain('motion-reduce:not-sr-only');
  });
});

describe('one main button', () => {
  it('finds a second one', () => {
    const { container } = render(
      <>
        <Button variant="primary">Save</Button>
        <Button>Cancel</Button>
        <Button variant="primary">Send</Button>
      </>,
    );
    expect(mainButtons(container).map((one) => one.textContent)).toEqual(['Save', 'Send']);
  });

  it('counts a dialog for itself', () => {
    render(
      <>
        <Button variant="primary">Save</Button>
        <Dialog title="A" defaultOpen footer={<Button variant="primary">Send</Button>} />
      </>,
    );
    expect(mainButtons(document.body).map((one) => one.textContent)).toEqual(['Send']);
  });
});

it('more contrast makes every line as strong as the outline of a field', () => {
  expect(css).toMatch(
    /@media \(prefers-contrast: more\) \{[^}]*--color-border: var\(--color-line-control\);/,
  );
});

it('a state is a sign and a word', () => {
  render(<State tone="danger">Refused</State>);
  expect(screen.getByText('Refused').parentElement?.querySelector('svg')).toBeTruthy();
});

it('a chip is on or off and says so', async () => {
  const change = vi.fn();
  render(<ToggleChip label="Refused only" onPressedChange={change} />);
  const chip = screen.getByRole('button', { name: 'Refused only', pressed: false });
  await userEvent.click(chip);
  expect(chip.getAttribute('aria-pressed')).toBe('true');
  expect(change).toHaveBeenCalledWith(true);
});

it('a choice of a few always has one chosen, and the arrows move', async () => {
  const change = vi.fn();
  render(
    <Segmented
      label="Theme"
      options={['System', 'Light', 'Dark'].map((one) => ({ value: one, label: one }))}
      onValueChange={change}
    />,
  );
  const system = screen.getByRole('radio', { name: 'System', checked: true });
  await userEvent.click(system);
  expect(system.getAttribute('aria-checked')).toBe('true');
  expect(change).not.toHaveBeenCalled();
  await userEvent.keyboard('{ArrowRight} ');
  expect(change).toHaveBeenCalledWith('Light');
});

describe('a table on a narrow screen', () => {
  interface Call {
    id: string;
    took: string;
    state: string;
  }
  const columns: ColumnDef<Call>[] = [
    { id: 'id', header: 'What for', sortKey: 'id', cell: ({ row }) => row.original.id },
    { id: 'took', header: 'Took', align: 'end', cell: ({ row }) => row.original.took },
    { id: 'state', header: 'State', onCard: 'state', cell: ({ row }) => row.original.state },
  ];

  it('is still a table when its rows are cards, and each value has its name', async () => {
    await act(async () => {
      render(
        <DataTable
          columns={columns}
          rows={[{ id: 'summary', took: '0.8 s', state: 'Answered' }]}
          rowId={(row) => row.id}
          empty={{ title: 'None' }}
        />,
      );
    });
    for (const role of ['table', 'rowgroup', 'row', 'columnheader', 'cell']) {
      expect(document.querySelector(`[role="${role}"]`), role).toBeTruthy();
    }
    const cell = screen.getByRole('cell', { name: '0.8 s' });
    expect(cell.getAttribute('data-label')).toBe('Took');
    expect(screen.getByRole('cell', { name: 'summary' }).className).toContain(
      'max-md:font-semibold',
    );
  });
});

it('a state that is neither good nor bad has a sign, a word and no colour of a state', () => {
  render(<State tone="off">Revoked</State>);
  const state = screen.getByText('Revoked').parentElement!;
  expect(state.querySelector('svg')).toBeTruthy();
  expect(state.className).toContain('text-text-muted');
});

it('a step that is done has a tick in the colour of ticks, on no filled disc', () => {
  render(
    <Steps
      current="b"
      steps={[
        { id: 'a', label: 'One' },
        { id: 'b', label: 'Two' },
      ]}
    />,
  );
  const sign = screen.getByText('One').closest('li')!.querySelector('[aria-hidden]')!;
  expect(sign.className).toContain('text-primary-on-surface');
  expect(sign.className).not.toContain('bg-success');
});

it('on a raised surface a button has a line that is seen', () => {
  expect(css).toMatch(/\.bg-surface-raised \{[^}]*--line-button: var\(--color-line-control\);/);
});
