import { Button } from '../button/Button';
import { errorText, mutedText, wrap } from '../classes';
import { Field } from '../field/Field';
import { Input } from '../input/Input';
import { policies } from '../policy-editor/PolicyEditor';
import type { Policy } from '../policy-editor/PolicyEditor';
import { Radio } from '../radio/Radio';
import { Select } from '../select/Select';
import { ConditionRow } from './ConditionRow';
import type { Given } from './ConditionRow';
import { english } from './words';
import type { RuleLabels } from './words';
import type { Problem, RuleValue, Then } from './rules';

export interface RuleBuilderProps {
  /** Exactly the when and then of a rule, as the gateway takes them. */
  value: RuleValue;
  onChange: (value: RuleValue) => void;
  names: Given[];
  groups: Given[];
  attributeNames: string[];
  /** What to show at the parts that are not finished. */
  problems?: Problem[];
  labels?: Partial<RuleLabels>;
}

const none = '-';

export function RuleBuilder({
  value,
  onChange,
  names,
  groups,
  attributeNames,
  problems = [],
  labels,
}: RuleBuilderProps) {
  const words = { ...english, ...labels };
  const { when, then } = value;
  const refusing = then.refuse !== undefined;
  const wrong = problems.find((one) => one.at === 'then');
  const act = (next: Then) => onChange({ when, then: next });

  /** Sets or takes away one of the two that serve a call. */
  const serve = (part: 'use_name' | 'use_policy', chosen: string) => {
    const name = part === 'use_name' ? chosen : (then.use_name ?? none);
    const policy = part === 'use_policy' ? chosen : (then.use_policy ?? none);
    act({
      ...(name === none ? {} : { use_name: name }),
      ...(policy === none ? {} : { use_policy: policy as Policy }),
    });
  };

  // A rule may give a name that is not in the list, such as the slug of a model.
  const known = names.map((one) => one.name);
  const offered = then.use_name && !known.includes(then.use_name) ? [then.use_name] : [];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 font-semibold">{words.conditions}</legend>
        {when.length === 0 && <p className={mutedText}>{words.always}</p>}
        {when.map((one, at) => (
          <ConditionRow
            key={at}
            number={at + 1}
            condition={one}
            names={names}
            groups={groups}
            attributeNames={attributeNames}
            problem={problems.find((p) => p.at === at)?.what}
            words={words}
            onChange={(next) =>
              onChange({ when: when.map((old, i) => (i === at ? next : old)), then })
            }
            onRemove={() => onChange({ when: when.filter((_, i) => i !== at), then })}
          />
        ))}
        <span>
          <Button
            onClick={() =>
              onChange({ when: [...when, { field: 'name', op: 'eq', value: '' }], then })
            }
          >
            {words.add}
          </Button>
        </span>
      </fieldset>
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 font-semibold">{words.action}</legend>
        <Radio
          aria-label={words.action}
          value={refusing ? 'refuse' : 'serve'}
          onValueChange={(next) => act(next === 'refuse' ? { refuse: '' } : {})}
          options={[
            { value: 'serve', label: words.serve },
            { value: 'refuse', label: words.refuse },
          ]}
        />
        {refusing ? (
          <Field
            label={words.reason}
            help={words.reasonHelp}
            error={wrong ? words.badReason : undefined}
          >
            <Input value={then.refuse} onChange={(e) => act({ refuse: e.target.value })} />
          </Field>
        ) : (
          <>
            <Field label={words.useName} help={words.useNameNote}>
              <Select
                value={then.use_name ?? none}
                onValueChange={(chosen) => serve('use_name', chosen)}
                options={[
                  { value: none, label: words.keepName },
                  ...[...known, ...offered].map((name) => ({ value: name, label: name })),
                ]}
              />
            </Field>
            <Field label={words.usePolicy}>
              <Select
                value={then.use_policy ?? none}
                onValueChange={(chosen) => serve('use_policy', chosen)}
                options={[
                  { value: none, label: words.keepPolicy },
                  ...policies.map((policy) => ({ value: policy, label: words.policy(policy) })),
                ]}
              />
            </Field>
            {wrong && (
              <p role="alert" className={`${errorText} ${wrap}`}>
                {words.noAction}
              </p>
            )}
          </>
        )}
      </fieldset>
    </div>
  );
}
