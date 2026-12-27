import { useState } from 'react';

import { PolicyEditor } from './PolicyEditor';
import type { PolicyCandidate, PolicyValue } from './PolicyEditor';

const two: PolicyCandidate[] = [
  { id: 'a', label: 'OpenAI', sublabel: 'gpt', priority: 1, weight: 70 },
  { id: 'b', label: 'Ein sehr langer Anbietername ohne Ende', priority: 2, weight: 30 },
];

function Held({ start, readOnly }: { start: PolicyValue['policy']; readOnly?: boolean }) {
  const [value, setValue] = useState<PolicyValue>({ policy: start, retries: 1, candidates: two });
  return (
    <PolicyEditor
      policy={value.policy}
      retries={value.retries ?? 0}
      readOnly={readOnly ?? false}
      candidates={value.candidates.map((one) => ({ ...two.find((x) => x.id === one.id)!, ...one }))}
      onChange={setValue}
    />
  );
}

export default { title: 'Special/PolicyEditor', component: PolicyEditor };
export const Order = { render: () => <Held start="priority" /> };
export const Split = { render: () => <Held start="split" /> };
export const Cheapest = { render: () => <Held start="cheapest" /> };
export const ReadOnly = { render: () => <Held start="split" readOnly /> };
export const Empty = {
  render: () => <PolicyEditor policy="priority" candidates={[]} onChange={() => {}} />,
};
export const German = {
  render: () => (
    <PolicyEditor
      policy="split"
      retries={1}
      candidates={two}
      onChange={() => {}}
      labels={{
        policy: 'Auswahlverfahren für die Anbieterreihenfolge',
        retries: 'Wiederholungsversuche bei Fehlschlägen',
        split: 'Aufteilung nach Gewichtungsverhältnissen',
        weight: (name) => `Gewichtungsanteil von ${name}`,
      }}
    />
  ),
};
