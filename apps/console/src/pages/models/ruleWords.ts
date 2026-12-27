import type { Condition, RuleLabels, RuleValue } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { useGroupNames } from './useGroupNames';

/** The words of the RuleBuilder, and a condition said in one line. */
export function useRuleWords() {
  const { t } = useTranslation();
  const groups = useGroupNames();
  const named = (value: unknown) => groups.find((g) => g.id === value)?.name ?? String(value);
  const w = (key: string, values?: Record<string, unknown>) => t(`page.rules.${key}`, values ?? {});
  const n = (key: string) => (number: number) => w(key, { number });
  const labels: RuleLabels = {
    conditions: w('conditions'),
    always: w('always'),
    add: w('addCondition'),
    condition: n('condition'),
    field: n('fieldOf'),
    operator: n('operatorOf'),
    value: n('valueOf'),
    remove: n('removeCondition'),
    removeText: t('common.remove'),
    fieldName: (field) => w(`field.${field.replace(/\.$/, '').replace('.', '_')}`),
    attributeName: n('attributeName'),
    tagName: n('tagName'),
    known: (names) => w('known', { names }),
    op: (op) => w(`op.${op}`),
    yes: w('yes'),
    no: w('no'),
    there: w('there'),
    notThere: w('notThere'),
    caller: (caller) => w(`caller.${caller}`),
    role: (role) => t(`common.role.${role}`),
    action: w('action'),
    serve: w('serve'),
    refuse: w('refuse'),
    reason: w('reason'),
    reasonHelp: w('reasonHelp'),
    badReason: w('badReason'),
    useName: w('useName'),
    useNameNote: w('useNameNote'),
    keepName: w('keepName'),
    usePolicy: w('usePolicy'),
    keepPolicy: w('keepPolicy'),
    policy: (policy) => t(`page.policy.${policy}`),
    noAction: w('noAction'),
    badName: w('badName'),
    noValue: w('noValue'),
    multi: {
      placeholder: t('common.choose'),
      options: t('common.controls.options'),
      remove: t('common.controls.remove'),
      none: t('common.controls.noneChosen'),
    },
    tags: {
      remove: t('common.controls.remove'),
      duplicate: t('common.controls.duplicate'),
      empty: t('common.controls.noTags'),
    },
  };

  const sentence = (one: Condition) => {
    const base = one.field.startsWith('user.attr.')
      ? 'user.attr.'
      : one.field.startsWith('tag.')
        ? 'tag.'
        : one.field;
    const name = one.field.slice(base.length);
    const value = Array.isArray(one.value) ? one.value.map(named).join(', ') : named(one.value);
    const field =
      base === 'tag.' || base === 'user.attr.'
        ? `${labels.fieldName(base)} ${name}`
        : labels.fieldName(base);
    if (one.op === 'exists') return `${field}: ${one.value ? labels.there : labels.notThere}`;
    return `${field} ${labels.op(one.op)} ${value}`;
  };

  /** What a rule does to a call, in one line. */
  const outcome = (then: RuleValue['then']) =>
    [
      then.use_name && t('page.rules.thenName', { name: then.use_name }),
      then.use_policy &&
        t('page.rules.thenPolicy', { policy: t(`page.policy.${then.use_policy}`) }),
      then.refuse && t('page.rules.thenRefuse', { reason: then.refuse }),
    ]
      .filter(Boolean)
      .join(' · ');
  return { labels, sentence, outcome };
}
