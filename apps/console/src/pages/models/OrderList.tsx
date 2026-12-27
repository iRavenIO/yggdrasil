// The one row of an ordered list, for the rules and the guards: the name and what it does at the left,
// and at the right, always in this order, its state, up, down and a menu.
import { IconButton, Menu, SortableList } from '@iraven/odin-ui';
import { Ellipsis } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The row of the shared list holds the content and the arrows as two boxes. Here the box of the content
 * gives its parts to the row, so that all controls stand on one line; on a phone that line is under the
 * text, with the state beside the name.
 */
const row = [
  '[&>ol]:border-y-0 [&>ol>li]:grid [&>ol>li]:items-center [&>ol>li]:gap-x-2 [&>ol>li]:gap-y-2',
  '[&>ol>li]:grid-cols-[minmax(0,1fr)_auto] md:[&>ol>li]:grid-cols-[minmax(0,1fr)_auto_auto_auto]',
  '[&>ol>li:first-child]:pt-0 [&>ol>li:last-child]:pb-0',
  '[&>ol>li>div]:contents [&>ol>li>span]:order-3 [&>ol>li>span]:ms-0 [&>ol>li>span]:justify-self-end',
  // A finger does not drag a row: it has the arrows.
  'max-md:[&>ol>li>span>span]:hidden [&_[data-move]]:w-control [&_[data-move]]:px-0',
].join(' ');

export interface OrderListProps<T extends { id: string; title: string }> {
  items: T[];
  label: string;
  readOnly: boolean;
  onOrder: (ids: string[]) => void;
  /** The name as a link, and under it what it does. */
  children: (item: T) => ReactNode;
  state: (item: T) => ReactNode;
  menu?: (item: T) => ComponentProps<typeof Menu>['items'];
}

export function OrderList<T extends { id: string; title: string }>({
  items,
  label,
  readOnly,
  onOrder,
  children,
  state,
  menu,
}: OrderListProps<T>) {
  const { t } = useTranslation();
  return (
    <div className={`min-w-0 ${row}`}>
      <SortableList
        items={items.map((one) => ({ ...one, name: one.title }))}
        label={label}
        readOnly={readOnly}
        onOrder={onOrder}
        labels={{
          up: (name) => t('page.policy.up', { name }),
          down: (name) => t('page.policy.down', { name }),
        }}
      >
        {(one) => (
          <>
            <div className="order-1 flex min-w-0 flex-col gap-1 text-body">{children(one)}</div>
            <div className="order-2 justify-self-end">{state(one)}</div>
            {menu && !readOnly && (
              <div className="order-4 justify-self-end">
                <Menu
                  trigger={
                    <IconButton
                      label={t('page.catalogue.more', { name: one.title })}
                      icon={<Ellipsis aria-hidden className="size-4" />}
                    />
                  }
                  items={menu(one)}
                />
              </div>
            )}
          </>
        )}
      </SortableList>
    </div>
  );
}
