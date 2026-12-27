import { say } from '../say';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { Button } from '../button/Button';
import { InCard } from '../card/in-card';
import { wrap } from '../classes';
import { cn } from '../cn';

export interface SortableItem {
  id: string;
  /** What the move buttons call the row. */
  name: string;
}

export interface SortableListProps<T extends SortableItem> {
  items: T[];
  /** The name of the list. */
  label: string;
  onOrder: (ids: string[]) => void;
  readOnly?: boolean;
  children: (item: T, index: number) => ReactNode;
  labels?: { up?: (name: string) => string; down?: (name: string) => string };
}

/** A list whose order a member changes by drag, or by two buttons on each row. */
export function SortableList<T extends SortableItem>({
  items,
  label,
  onOrder,
  readOnly = false,
  children,
  labels,
}: SortableListProps<T>) {
  const up = labels?.up ?? ((name: string) => say('Move {{name}} up', { name }));
  const down = labels?.down ?? ((name: string) => say('Move {{name}} down', { name }));
  // The edge of a card is line enough.
  const inCard = useContext(InCard);
  const [dragged, setDragged] = useState<string>();
  const moved = useRef<{ id: string; by: -1 | 1 }>(undefined);
  const list = useRef<HTMLOListElement>(null);

  // A row that moved takes its button with it, and at an end that button is switched off.
  useLayoutEffect(() => {
    const was = moved.current;
    if (!was) return;
    moved.current = undefined;
    const row = [...(list.current?.children ?? [])].find(
      (one) => one.getAttribute('data-id') === was.id,
    );
    const both = [...(row?.querySelectorAll<HTMLButtonElement>('[data-move]') ?? [])];
    const same = both[was.by < 0 ? 0 : 1];
    (same?.disabled ? both[was.by < 0 ? 1 : 0] : same)?.focus();
  });

  const move = (id: string, to: number) => {
    const ids = items.map((one) => one.id);
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return false;
    ids.splice(to, 0, ...ids.splice(from, 1));
    onOrder(ids);
    return true;
  };

  const step = (id: string, index: number, by: -1 | 1) => {
    if (move(id, index + by)) moved.current = { id, by };
  };

  return (
    <ol
      ref={list}
      aria-label={label}
      className={cn(
        'flex min-w-0 flex-col divide-y divide-border',
        !inCard && 'border-y border-border',
      )}
    >
      {items.map((item, index) => (
        <li
          key={item.id}
          data-id={item.id}
          onDragStart={() => setDragged(item.id)}
          onDragOver={(event) => !readOnly && event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (dragged && !readOnly) move(dragged, index);
            setDragged(undefined);
          }}
          className="flex min-w-0 flex-wrap items-center gap-3 py-3"
        >
          <div
            className={cn(
              'flex basis-full flex-wrap items-center gap-3 md:basis-0 md:flex-1',
              wrap,
            )}
          >
            {children(item, index)}
          </div>
          {!readOnly && (
            <span className="ms-auto flex items-center gap-2">
              {/* Only the handle drags: text in a row can be marked and a slider moved. */}
              <span aria-hidden draggable className="cursor-grab text-text-muted">
                <GripVertical className="size-4" />
              </span>
              <Button
                data-move
                variant="quiet"
                aria-label={up(item.name)}
                disabled={index === 0}
                icon={<ArrowUp aria-hidden className="size-4" />}
                onClick={() => step(item.id, index, -1)}
              />
              <Button
                data-move
                variant="quiet"
                aria-label={down(item.name)}
                disabled={index === items.length - 1}
                icon={<ArrowDown aria-hidden className="size-4" />}
                onClick={() => step(item.id, index, 1)}
              />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
