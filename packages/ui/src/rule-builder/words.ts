import type { Policy } from '../policy-editor/PolicyEditor';
import type { Operator } from './rules';

export interface RuleLabels {
  conditions: string;
  always: string;
  add: string;
  condition: (n: number) => string;
  field: (n: number) => string;
  operator: (n: number) => string;
  value: (n: number) => string;
  remove: (n: number) => string;
  removeText: string;
  fieldName: (field: string) => string;
  attributeName: (n: number) => string;
  tagName: (n: number) => string;
  known: (names: string) => string;
  op: (op: Operator) => string;
  yes: string;
  no: string;
  there: string;
  notThere: string;
  caller: (caller: string) => string;
  role: (role: string) => string;
  action: string;
  serve: string;
  refuse: string;
  reason: string;
  reasonHelp: string;
  badReason: string;
  useName: string;
  useNameNote: string;
  keepName: string;
  usePolicy: string;
  keepPolicy: string;
  policy: (policy: Policy) => string;
  noAction: string;
  badName: string;
  noValue: string;
  multi: { placeholder?: string; options?: string; remove?: string; none?: string };
  tags: { remove?: string; duplicate?: string; empty?: string };
}

const fieldNames: Record<string, string> = {
  name: 'Name asked',
  door: 'Door',
  stream: 'Asks for a stream',
  has_tools: 'Has tools',
  has_images: 'Has images',
  input_tokens: 'Estimated input tokens',
  caller: 'Kind of caller',
  'user.role': 'Role of the user',
  'user.groups': 'Groups of the user',
  'user.attr.': 'An attribute of the user',
  'key.id': 'Id of the key',
  'tag.': 'A tag of the call',
};

const ops: Record<Operator, string> = {
  eq: 'is',
  ne: 'is not',
  in: 'is one of',
  not_in: 'is none of',
  gt: 'is greater than',
  lt: 'is less than',
  exists: 'is given or not',
};

export const english: RuleLabels = {
  conditions: 'When all of these hold',
  always: 'No condition: the rule matches every call.',
  add: 'Add condition',
  condition: (n) => `Condition ${n}`,
  field: (n) => `Field of condition ${n}`,
  operator: (n) => `Operator of condition ${n}`,
  value: (n) => `Value of condition ${n}`,
  remove: (n) => `Remove condition ${n}`,
  removeText: 'Remove',
  fieldName: (field) => fieldNames[field] ?? field,
  attributeName: (n) => `Attribute name of condition ${n}`,
  tagName: (n) => `Tag name of condition ${n}`,
  known: (names) => `In use: ${names}`,
  op: (op) => ops[op],
  yes: 'Yes',
  no: 'No',
  there: 'It is given',
  notThere: 'It is not given',
  caller: (caller) => caller,
  role: (role) => role,
  action: 'Then',
  serve: 'Serve it another way',
  refuse: 'Refuse the call',
  reason: 'Reason code',
  reasonHelp: 'Small letters, digits and . _ - , answered to the caller.',
  badReason: 'Give a reason code of 1 to 64 small letters, digits and . _ -',
  useName: 'Name to use',
  useNameNote: 'This leads callers to a name even if they may not ask for it themselves.',
  keepName: 'Keep the asked name',
  usePolicy: 'Policy to use',
  keepPolicy: 'Keep the policy of the name',
  policy: (policy) => policy[0]!.toUpperCase() + policy.slice(1),
  noAction: 'Choose a name or a policy, or refuse the call.',
  badName: 'Give a name of small letters, digits and _',
  noValue: 'Give a value.',
  multi: {},
  tags: {},
};
