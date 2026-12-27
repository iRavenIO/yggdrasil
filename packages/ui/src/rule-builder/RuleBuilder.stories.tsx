import { useState } from 'react';

import { RuleBuilder } from './RuleBuilder';
import type { RuleValue } from './rules';

const names = [{ id: 'n', name: 'chat' }];
const full: RuleValue = {
  when: [
    { field: 'user.groups', op: 'in', value: ['g'] },
    { field: 'tag.app', op: 'eq', value: 'web' },
  ],
  then: { use_name: 'chat' },
};

function Held({ start }: { start: RuleValue }) {
  const [value, setValue] = useState(start);
  return (
    <RuleBuilder
      value={value}
      onChange={setValue}
      names={names}
      groups={[{ id: 'g', name: 'Staff' }]}
      attributeNames={['team']}
    />
  );
}

export default { title: 'Special/RuleBuilder', component: RuleBuilder };
export const Conditions = { render: () => <Held start={full} /> };
export const Refuse = { render: () => <Held start={{ when: [], then: { refuse: 'no' } }} /> };
export const Problems = {
  render: () => (
    <RuleBuilder
      value={{ when: [{ field: 'name', op: 'eq', value: '' }], then: {} }}
      onChange={() => {}}
      names={[]}
      groups={[]}
      attributeNames={[]}
      problems={[
        { at: 0, what: 'value' },
        { at: 'then', what: 'action' },
      ]}
    />
  ),
};
export const German = {
  render: () => (
    <RuleBuilder
      value={full}
      onChange={() => {}}
      names={names}
      groups={[]}
      attributeNames={[]}
      labels={{
        useNameNote:
          'Aufrufende gelangen auch zu Modellnamen, die sie selbst nicht verwenden dürfen.',
      }}
    />
  ),
};
