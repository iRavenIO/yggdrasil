// The conditions and the action of a rule, exactly as the gateway has them. What it
// takes and this cannot read is a rule of a newer version.
import { policies } from '../policy-editor/PolicyEditor';
import type { Policy } from '../policy-editor/PolicyEditor';

/** The two that end in a dot take a name after it. */
export const fields = [
  'name',
  'door',
  'stream',
  'has_tools',
  'has_images',
  'input_tokens',
  'caller',
  'user.role',
  'user.groups',
  'user.attr.',
  'key.id',
  'tag.',
] as const;

export type Operator = 'eq' | 'ne' | 'in' | 'not_in' | 'gt' | 'lt' | 'exists';

export interface Condition {
  field: string;
  op: Operator;
  /** null: a number that is not typed yet. */
  value: string | number | boolean | null | (string | number)[];
}

export interface Then {
  use_name?: string;
  use_policy?: Policy;
  refuse?: string;
}

export interface RuleValue {
  when: Condition[];
  then: Then;
}

export type Kind = 'text' | 'boolean' | 'number' | 'list' | 'free';

export const attributePrefix = 'user.attr.';
export const tagPrefix = 'tag.';
const attributeName = /^[a-z][a-z0-9_]{0,39}$/;
const tagName = /^[a-z0-9_]{1,32}$/;
const reason = /^[a-z0-9_.-]{1,64}$/;

/** The field without the name a member gave: what is chosen in the list of fields. */
export function baseOf(field: string): string {
  if (field.startsWith(attributePrefix)) return attributePrefix;
  return field.startsWith(tagPrefix) ? tagPrefix : field;
}

export function kindOf(field: string): Kind | undefined {
  const base = baseOf(field);
  if (base === attributePrefix || base === tagPrefix) return 'free';
  if (!(fields as readonly string[]).includes(base)) return undefined;
  if (base === 'stream' || base === 'has_tools' || base === 'has_images') return 'boolean';
  if (base === 'input_tokens') return 'number';
  return base === 'user.groups' ? 'list' : 'text';
}

const byKind: Record<Kind, Operator[]> = {
  text: ['eq', 'ne', 'in', 'not_in', 'exists'],
  boolean: ['eq', 'ne', 'exists'],
  number: ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists'],
  list: ['eq', 'ne', 'in', 'not_in', 'exists'],
  free: ['eq', 'ne', 'in', 'not_in', 'gt', 'lt', 'exists'],
};

export function operators(field: string): Operator[] {
  const kind = kindOf(field);
  return kind ? byKind[kind] : [];
}

/** Whether the value is a list: for in and not_in, and for the groups compared as a whole. */
export function takesList(field: string, op: Operator): boolean {
  return op === 'in' || op === 'not_in' || (kindOf(field) === 'list' && op !== 'exists');
}

function start(field: string, op: Operator): Condition['value'] {
  if (op === 'exists') return true;
  if (takesList(field, op)) return [];
  if (op === 'gt' || op === 'lt') return null;
  const kind = kindOf(field);
  if (kind === 'boolean') return true;
  return kind === 'number' ? null : '';
}

export function withOp(was: Condition, op: Operator): Condition {
  return { field: was.field, op, value: start(was.field, op) };
}

export function withField(was: Condition, field: string): Condition {
  const op = operators(field).includes(was.op) ? was.op : 'eq';
  return { field, op, value: start(field, op) };
}

function fits(field: string, op: Operator, value: unknown): boolean {
  const kind = kindOf(field)!;
  const one = (v: unknown) =>
    kind === 'boolean'
      ? typeof v === 'boolean'
      : kind === 'number'
        ? typeof v === 'number'
        : typeof v === 'string';
  if (op === 'exists') return typeof value === 'boolean';
  if (op === 'gt' || op === 'lt') return typeof value === 'number';
  if (takesList(field, op)) return Array.isArray(value) && value.every(one);
  return one(value);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readCondition(raw: unknown): Condition | null {
  if (!isRecord(raw) || Object.keys(raw).sort().join() !== 'field,op,value') return null;
  const { field, op, value } = raw;
  if (typeof field !== 'string' || !kindOf(field)) return null;
  const base = baseOf(field);
  const name = field.slice(base.length);
  if (base === attributePrefix && !attributeName.test(name)) return null;
  if (base === tagPrefix && !tagName.test(name)) return null;
  const known = operators(field).find((one) => one === op);
  if (!known || !fits(field, known, value)) return null;
  return { field, op: known, value: value as Condition['value'] };
}

function readThen(raw: unknown): Then | null {
  if (!isRecord(raw)) return null;
  const { use_name, use_policy, refuse, ...rest } = raw;
  const policy = policies.find((one) => one === use_policy);
  const none = use_name === undefined && use_policy === undefined && refuse === undefined;
  if (Object.keys(rest).length > 0 || none) return null;
  if (use_name !== undefined && (typeof use_name !== 'string' || !use_name)) return null;
  if (use_policy !== undefined && !policy) return null;
  if (refuse !== undefined && (typeof refuse !== 'string' || !reason.test(refuse))) return null;
  if (refuse !== undefined && (use_name !== undefined || use_policy !== undefined)) return null;
  return {
    ...(typeof use_name === 'string' ? { use_name } : {}),
    ...(policy ? { use_policy: policy } : {}),
    ...(typeof refuse === 'string' ? { refuse } : {}),
  };
}

/** The rule as the console can edit it, or null: then it is shown and never written. */
export function readRule(when: unknown, then: unknown): RuleValue | null {
  if (!Array.isArray(when)) return null;
  const conditions = when.map(readCondition);
  const action = readThen(then);
  if (!action || conditions.some((one) => one === null)) return null;
  return { when: conditions.filter((one) => one !== null), then: action };
}

export interface Problem {
  /** The number of the condition, from 0, or the action. */
  at: number | 'then';
  what: 'name' | 'value' | 'action' | 'reason';
}

/** What a member still has to finish before the rule can be sent. */
export function problems({ when, then }: RuleValue): Problem[] {
  const out: Problem[] = [];
  when.forEach((one, at) => {
    const base = baseOf(one.field);
    const name = one.field.slice(base.length);
    if (
      (base === attributePrefix && !attributeName.test(name)) ||
      (base === tagPrefix && !tagName.test(name))
    )
      out.push({ at, what: 'name' });
    else if (
      !fits(one.field, one.op, one.value) ||
      (Array.isArray(one.value) && one.value.length === 0 && takesList(one.field, one.op))
    )
      out.push({ at, what: 'value' });
    else if (one.value === '' && kindOf(one.field) !== 'free') out.push({ at, what: 'value' });
  });
  if (then.refuse !== undefined) {
    if (!reason.test(then.refuse)) out.push({ at: 'then', what: 'reason' });
  } else if (!then.use_name && !then.use_policy) out.push({ at: 'then', what: 'action' });
  return out;
}
