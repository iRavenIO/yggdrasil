import { useState } from 'react';

import { Card } from '../card/Card';
import { SortableList } from './SortableList';
import type { SortableListProps } from './SortableList';

const two = [
  { id: 'a', name: 'First' },
  { id: 'b', name: 'Eine sehr lange Bezeichnung ohne absehbares Ende' },
];

function Held(props: Pick<SortableListProps<(typeof two)[0]>, 'readOnly' | 'labels'>) {
  const [items, setItems] = useState(two);
  return (
    <SortableList
      items={items}
      label="Rows"
      onOrder={(ids) => setItems(ids.map((id) => two.find((one) => one.id === id)!))}
      {...props}
    >
      {(item) => <span>{item.name}</span>}
    </SortableList>
  );
}

export default { title: 'Layout/SortableList', component: SortableList };
export const Order = { render: () => <Held /> };
export const ReadOnly = { render: () => <Held readOnly /> };
export const InACard = {
  render: () => (
    <Card title="The order">
      <Held />
    </Card>
  ),
};
export const Empty = {
  render: () => (
    <SortableList items={[]} label="Rows" onOrder={() => {}}>
      {() => null}
    </SortableList>
  ),
};
export const German = {
  render: () => (
    <Held
      labels={{
        up: (name) => `${name} nach oben verschieben`,
        down: (name) => `${name} nach unten verschieben`,
      }}
    />
  ),
};
