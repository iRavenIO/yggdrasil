import { useState } from 'react';

import { Button } from '../button/Button';
import { errorText } from '../classes';
import { Field } from '../field/Field';
import { Input } from '../input/Input';
import { MultiSelect } from '../multi-select/MultiSelect';
import { NumberInput } from '../number-input/NumberInput';
import { Select } from '../select/Select';
import { TagInput } from '../tag-input/TagInput';
import { baseOf, fields, kindOf, operators, takesList, withField, withOp } from './rules';
import type { Condition, Operator, Problem } from './rules';
import type { RuleLabels } from './words';

export interface Given {
  id: string;
  name: string;
}

const doors = ['openai_chat', 'openai_responses', 'embeddings', 'native', 'anthropic_messages'];
const callers = ['user', 'user_key', 'key'];
const roles = ['owner', 'admin', 'developer', 'reader'];

interface Props {
  number: number;
  condition: Condition;
  names: Given[];
  groups: Given[];
  attributeNames: string[];
  problem: Problem['what'] | undefined;
  words: RuleLabels;
  onChange: (next: Condition) => void;
  onRemove: () => void;
}

/** What may be chosen for a field, where it is not free text. */
function choices({ condition, names, groups, words }: Props) {
  const plain = (list: string[], label: (value: string) => string) =>
    list.map((value) => ({ value, label: label(value) }));
  switch (condition.field) {
    case 'name':
      return names.length ? names.map((one) => ({ value: one.name, label: one.name })) : undefined;
    case 'door':
      return plain(doors, (door) => door);
    case 'caller':
      return plain(callers, words.caller);
    case 'user.role':
      return plain(roles, words.role);
    case 'user.groups':
      return groups.length ? groups.map((one) => ({ value: one.id, label: one.name })) : undefined;
    default:
      return undefined;
  }
}

function Value(props: Props) {
  const { number, condition, words, onChange } = props;
  const { field, op, value } = condition;
  const label = words.value(number);
  const set = (next: Condition['value']) => onChange({ ...condition, value: next });
  const kind = kindOf(field);

  if (op === 'exists' || kind === 'boolean') {
    const [yes, no] = op === 'exists' ? [words.there, words.notThere] : [words.yes, words.no];
    return (
      <Select
        aria-label={label}
        value={String(value)}
        onValueChange={(chosen) => set(chosen === 'true')}
        options={[
          { value: 'true', label: yes },
          { value: 'false', label: no },
        ]}
      />
    );
  }
  if (op === 'gt' || op === 'lt' || (kind === 'number' && !takesList(field, op)))
    return (
      <NumberInput
        aria-label={label}
        value={typeof value === 'number' ? value : null}
        onValueChange={set}
      />
    );

  const offered = choices(props);
  if (takesList(field, op)) {
    const list = Array.isArray(value) ? value.map(String) : [];
    if (offered) {
      // What the rule holds and the console does not know stays in the list.
      const more = list.filter((one) => !offered.some((o) => o.value === one));
      return (
        <MultiSelect
          aria-label={label}
          value={list}
          onValueChange={set}
          options={[...offered, ...more.map((one) => ({ value: one, label: one }))]}
          labels={words.multi}
        />
      );
    }
    return (
      <TagInput
        aria-label={label}
        value={list}
        onValueChange={(next) =>
          set(kind === 'number' ? next.map(Number).filter(Number.isFinite) : next)
        }
        labels={words.tags}
      />
    );
  }
  const text = typeof value === 'string' ? value : '';
  if (offered) {
    const more = text && !offered.some((o) => o.value === text) ? [text] : [];
    return (
      <Select
        aria-label={label}
        value={text}
        onValueChange={set}
        options={[...offered, ...more.map((one) => ({ value: one, label: one }))]}
      />
    );
  }
  return <Input aria-label={label} value={text} onChange={(e) => set(e.target.value)} />;
}

export function ConditionRow(props: Props) {
  const { number, condition, attributeNames, problem, words, onChange, onRemove } = props;
  const base = baseOf(condition.field);
  const named = base.endsWith('.');
  // The part a member types; kept apart so that an empty name is still the chosen field.
  const [name, setName] = useState(condition.field.slice(base.length));
  const shown = condition.field.slice(base.length) || (named ? name : '');

  return (
    <div
      role="group"
      aria-label={words.condition(number)}
      className="flex min-w-0 flex-col gap-2 rounded-row border border-border p-3"
    >
      <Select
        aria-label={words.field(number)}
        value={base}
        onValueChange={(next) => {
          setName('');
          onChange(withField(condition, next));
        }}
        options={fields.map((one) => ({ value: one, label: words.fieldName(one) }))}
      />
      {named && (
        <Field
          label={base === 'tag.' ? words.tagName(number) : words.attributeName(number)}
          help={
            base === 'user.attr.' && attributeNames.length
              ? words.known(attributeNames.join(', '))
              : undefined
          }
        >
          <Input
            value={shown}
            onChange={(e) => {
              setName(e.target.value);
              onChange({ ...condition, field: base + e.target.value });
            }}
          />
        </Field>
      )}
      <Select
        aria-label={words.operator(number)}
        value={condition.op}
        onValueChange={(op) => onChange(withOp(condition, op as Operator))}
        options={operators(condition.field).map((op) => ({ value: op, label: words.op(op) }))}
      />
      <Value {...props} />
      {problem && (
        <p role="alert" className={errorText}>
          {problem === 'name' ? words.badName : words.noValue}
        </p>
      )}
      <span>
        <Button variant="quiet" aria-label={words.remove(number)} onClick={onRemove}>
          {words.removeText}
        </Button>
      </span>
    </div>
  );
}
