// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';

import { Card } from '../card/Card';
import { SortableList } from './SortableList';

afterEach(cleanup);

let last: string[] = [];
function Held({ readOnly = false }: { readOnly?: boolean }) {
  const [ids, setIds] = useState(['a', 'b', 'c']);
  return (
    <SortableList
      items={ids.map((id) => ({ id, name: id.toUpperCase() }))}
      label="Things"
      readOnly={readOnly}
      onOrder={(next) => {
        last = next;
        setIds(next);
      }}
    >
      {(item) => <span>{item.name}</span>}
    </SortableList>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

describe('SortableList', () => {
  test('moves by drag', () => {
    render(<Held />);
    const rows = screen.getAllByRole('listitem');
    fireEvent.dragStart(rows[2]!);
    fireEvent.drop(rows[0]!);
    expect(last).toEqual(['c', 'a', 'b']);
  });

  test('moves by the buttons, and focus stays on the row that moved', () => {
    render(<Held />);
    button('Move B up').focus();
    fireEvent.click(button('Move B up'));
    expect(last).toEqual(['b', 'a', 'c']);
    // At the top "up" cannot be pressed any more, so focus is on "down" of the same row.
    expect(document.activeElement).toBe(button('Move B down'));
    fireEvent.click(button('Move B down'));
    expect(document.activeElement).toBe(button('Move B down'));
  });

  test('read only has no control and nothing to drag', () => {
    const { container } = render(<Held readOnly />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('[draggable="true"]')).toBeNull();
  });

  test('draws no line of its own in a card', () => {
    const list = (
      <SortableList items={[{ id: 'a', name: 'A' }]} label="Rows" onOrder={() => {}}>
        {(one) => one.name}
      </SortableList>
    );
    const { rerender } = render(list);
    expect(screen.getByRole('list').className).toContain('border-y');
    rerender(<Card>{list}</Card>);
    expect(screen.getByRole('list').className).not.toContain('border-y');
  });
});
