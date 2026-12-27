import { describe, expect, test } from 'vitest';

import { fields, operators, problems, readRule, withField, withOp } from './rules';
import type { RuleValue } from './rules';

// What each field takes. The same list the gateway has.
const table: [string, string[]][] = [
  ['name', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['door', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['stream', ['eq', 'ne', 'exists']],
  ['has_tools', ['eq', 'ne', 'exists']],
  ['has_images', ['eq', 'ne', 'exists']],
  ['input_tokens', ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists']],
  ['caller', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['user.role', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['user.groups', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['user.attr.team', ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists']],
  ['key.id', ['eq', 'ne', 'in', 'not_in', 'exists']],
  ['tag.app', ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists']],
];

const rule = (field: string, op: string, value: unknown): unknown => [{ field, op, value }];
const then = { use_name: 'chat' };

/** A value of the right type for a field and an operator, as the gateway takes it. */
function sample(field: string, op: string): unknown {
  if (op === 'exists') return true;
  if (op === 'gt' || op === 'lt') return 5;
  const one =
    field === 'input_tokens'
      ? 5
      : ['stream', 'has_tools', 'has_images'].includes(field)
        ? false
        : 'x';
  return op === 'in' || op === 'not_in' || field === 'user.groups' ? [one] : one;
}

describe('the fields and operators of a rule', () => {
  test('every field is offered', () => {
    expect(fields.map((f) => (f.endsWith('.') ? `${f}` : f))).toEqual(
      table.map(([f]) => f.replace(/(user\.attr\.|tag\.).*/, '$1')),
    );
  });

  test.each(table)('%s takes its operators and no other', (field, ops) => {
    expect(operators(field)).toEqual(ops);
    for (const op of ops) {
      const when = rule(field, op, sample(field, op));
      const read = readRule(when, then);
      expect(read).toEqual({ when, then });
      expect(problems(read!)).toEqual([]);
    }
    for (const op of ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists'].filter(
      (o) => !ops.includes(o),
    ))
      expect(readRule(rule(field, op, sample(field, op)), then)).toBeNull();
  });

  test.each(table)('a change to %s gives a value of its type', (field, ops) => {
    const first = withField({ field: 'name', op: 'gt', value: 3 }, field);
    expect(first.field).toBe(field);
    for (const op of ops) {
      const next = withOp(first, op as never);
      // Still empty where a member has to type, never of another type.
      expect(readRule([next], then) ?? problems({ when: [next], then })).not.toBeNull();
    }
  });

  test.each([
    ['a field of a newer version', rule('region', 'eq', 'eu'), then],
    ['an operator of a newer version', rule('name', 'matches', 'a.*'), then],
    ['a value of another type', rule('stream', 'eq', 'yes'), then],
    ['one more member of a condition', [{ field: 'name', op: 'eq', value: 'a', not: true }], then],
    ['an action of a newer version', [], { delay: 5 }],
    ['a policy of a newer version', [], { use_policy: 'newest' }],
    ['no action', [], {}],
    ['refuse with a name', [], { refuse: 'no', use_name: 'chat' }],
    ['not a list', { all: [] }, then],
  ])('%s cannot be read', (_, when, action) => {
    expect(readRule(when, action)).toBeNull();
  });

  test('what is not finished is said, by condition', () => {
    const value: RuleValue = {
      when: [
        { field: 'user.attr.', op: 'eq', value: 'a' },
        { field: 'input_tokens', op: 'gt', value: null },
        { field: 'name', op: 'in', value: [] },
      ],
      then: { refuse: 'Not Allowed' },
    };
    expect(problems(value)).toEqual([
      { at: 0, what: 'name' },
      { at: 1, what: 'value' },
      { at: 2, what: 'value' },
      { at: 'then', what: 'reason' },
    ]);
  });
});
