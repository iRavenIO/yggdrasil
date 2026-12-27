import { Field } from '../field/Field';
import { NumberInput } from '../number-input/NumberInput';
import { Select } from '../select/Select';
import { Slider } from '../slider/Slider';
import { SortableList } from '../sortable/SortableList';
import { normalize, rebalance } from './weights';

export const policies = ['priority', 'split', 'cheapest', 'fastest', 'stable'] as const;
export type Policy = (typeof policies)[number];

export interface PolicyCandidate {
  id: string;
  label: string;
  sublabel?: string;
  priority: number;
  weight: number;
  estCredits?: number;
  /** The time of a whole call, and to the first byte of a stream. */
  avgMs?: number;
  firstByteMs?: number;
  failShare?: number;
  state?: 'closed' | 'open';
}

export interface PolicyValue {
  policy: Policy;
  candidates: { id: string; priority: number; weight: number }[];
  retries?: number;
}

export interface PolicyLabels {
  policy: string;
  priority: string;
  split: string;
  cheapest: string;
  fastest: string;
  stable: string;
  retries: string;
  candidates: string;
  up: (name: string) => string;
  down: (name: string) => string;
  weight: (name: string) => string;
  /** The name of the number field beside the slider. */
  weightNumber: (name: string) => string;
  cost: string;
  speed: string;
  failures: string;
  unknown: string;
  open: string;
  /** A value with its unit. */
  costValue: (credits: number) => string;
  speedValue: (ms: number) => string;
  firstByteValue: (ms: number) => string;
  failureValue: (percent: number) => string;
  weightValue: (percent: number) => string;
}

const english: PolicyLabels = {
  policy: 'Policy',
  priority: 'In order',
  split: 'Split by weight',
  cheapest: 'Cheapest',
  fastest: 'Fastest',
  stable: 'Most stable',
  retries: 'Retries',
  candidates: 'Candidates',
  up: (name) => `Move ${name} up`,
  down: (name) => `Move ${name} down`,
  weight: (name) => `Weight of ${name}`,
  weightNumber: (name) => `Weight of ${name} as a number`,
  cost: 'Cost now',
  speed: 'Speed now',
  failures: 'Failures now',
  unknown: 'not known',
  open: 'switched out after failures',
  costValue: (credits) => `${credits} credits`,
  speedValue: (ms) => `${ms} ms`,
  firstByteValue: (ms) => `${ms} ms to the first byte`,
  failureValue: (percent) => `${percent} %`,
  weightValue: (percent) => `${percent} %`,
};

export interface PolicyEditorProps {
  policy: Policy;
  candidates: PolicyCandidate[];
  retries?: number;
  onChange: (value: PolicyValue) => void;
  readOnly?: boolean;
  labels?: Partial<PolicyLabels>;
}

export function PolicyEditor({
  policy,
  candidates,
  retries,
  onChange,
  readOnly = false,
  labels,
}: PolicyEditorProps) {
  const words = { ...english, ...labels };
  const ordered = [...candidates].sort((a, b) => a.priority - b.priority);
  // Where the order decides: in order, and for what follows the first of a split.
  const sorted = policy === 'priority' || policy === 'split';
  const shown = sorted ? ordered : candidates;
  const weights = normalize(candidates.map((one) => one.weight));

  const send = (next: {
    policy?: Policy;
    list?: PolicyCandidate[];
    weights?: number[];
    retries?: number;
  }) => {
    const list = next.list ?? candidates;
    const nextPolicy = next.policy ?? policy;
    // A split is only ever handed on with weights that sum to 100.
    const given =
      next.weights ??
      (nextPolicy === 'split'
        ? normalize(list.map((one) => one.weight))
        : list.map((one) => one.weight));
    const count = next.retries ?? retries;
    onChange({
      policy: nextPolicy,
      candidates: list.map((one, index) => ({
        id: one.id,
        priority: one.priority,
        weight: given[index]!,
      })),
      ...(count === undefined ? {} : { retries: count }),
    });
  };

  const reorder = (ids: string[]) =>
    send({
      list: ids.map((id, index) => ({
        ...candidates.find((one) => one.id === id)!,
        priority: index + 1,
      })),
    });

  /** What the policy goes by now, and its value, which stands alone for right to left. */
  const now = (one: PolicyCandidate) => {
    const line = (name: string, value: string) => (
      <span className="text-small">
        {name}: <bdi>{value}</bdi>
      </span>
    );
    if (policy === 'cheapest') {
      const known = one.estCredits;
      return line(words.cost, known === undefined ? words.unknown : words.costValue(known));
    }
    if (policy === 'fastest') {
      const known = one.avgMs;
      const first = one.firstByteMs;
      return (
        <>
          {line(words.speed, known === undefined ? words.unknown : words.speedValue(known))}
          {first !== undefined && <span className="text-small">{words.firstByteValue(first)}</span>}
        </>
      );
    }
    if (policy === 'stable') {
      const known = one.failShare;
      return line(
        words.failures,
        known === undefined ? words.unknown : words.failureValue(Math.round(known * 100)),
      );
    }
    return null;
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Field label={words.policy}>
          <Select
            value={policy}
            disabled={readOnly}
            onValueChange={(value) => {
              const chosen = policies.find((one) => one === value);
              if (chosen) send({ policy: chosen });
            }}
            options={policies.map((value) => ({ value, label: words[value] }))}
          />
        </Field>
        {retries !== undefined && (
          <Field label={words.retries}>
            <NumberInput
              value={retries}
              min={0}
              max={5}
              disabled={readOnly}
              onValueChange={(value) => value !== null && send({ retries: value })}
            />
          </Field>
        )}
      </div>
      <SortableList
        items={shown.map((one) => ({ ...one, name: one.label }))}
        label={words.candidates}
        readOnly={readOnly || !sorted}
        onOrder={reorder}
        labels={{ up: words.up, down: words.down }}
      >
        {(one) => {
          const at = candidates.findIndex((other) => other.id === one.id);
          const move = (value: number) => send({ weights: rebalance(weights, at, value) });
          return (
            <>
              <span className="min-w-0 basis-full wrap-anywhere md:basis-0 md:flex-1">
                <span className="font-semibold">{one.label}</span>
                {one.sublabel && (
                  <span className="block text-small text-text-muted">{one.sublabel}</span>
                )}
                {one.state === 'open' && <span className="block text-small">{words.open}</span>}
              </span>
              {now(one)}
              {policy === 'split' && (
                <span className="flex min-w-0 basis-full flex-wrap items-start gap-3 md:basis-0 md:flex-1">
                  <span className="min-w-0 flex-1">
                    <Slider
                      aria-label={words.weight(one.label)}
                      value={weights[at]!}
                      disabled={readOnly}
                      format={words.weightValue}
                      onValueChange={move}
                    />
                  </span>
                  <span className="w-1/4 min-w-0">
                    <NumberInput
                      aria-label={words.weightNumber(one.label)}
                      value={weights[at]!}
                      min={0}
                      max={100}
                      disabled={readOnly}
                      onValueChange={(value) => value !== null && move(value)}
                    />
                  </span>
                </span>
              )}
            </>
          );
        }}
      </SortableList>
    </div>
  );
}
