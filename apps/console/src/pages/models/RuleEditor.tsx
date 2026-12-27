// One rule, new or stored, with what it would do beside it.
import {
  Card,
  EffectPanel,
  Field,
  Input,
  PageHeader,
  problems,
  readRule,
  RuleBuilder,
  Switch,
} from '@iraven/odin-ui';
import type { Problem, RuleValue } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';

import { change, create, useNames, useRefresh, useRules } from '../../api/hooks/huginn';
import type { Rule } from '../../api/hooks/huginn';
import { Changes, useDraft } from '../../shell/editing';
import type { Stored } from '../../shell/editing';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { TodayUse } from '../../shell/TodayUse';
import { Refusal, useFieldError } from './common';
import { useMember } from '../../auth/useMember';
import { IdleBar, besideBar } from './IdleBar';
import { useRuleWords } from './ruleWords';
import { TryPast } from './TryPast';
import { useGroupNames } from './useGroupNames';

interface Value {
  title: string;
  enabled: boolean;
  rule: RuleValue;
}

const blank: Value = { title: '', enabled: true, rule: { when: [], then: {} } };

export default function RuleEditor({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const rules = useRules(id !== undefined);
  if (id === undefined) return <Editor title={title} stored={{ version: 0, value: blank }} />;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* A page has its heading also while the object is read, and when it cannot be. */}
      {!rules.data && <PageHeader title={title} />}
      <PageState
        query={rules}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.rules.notRead')}
      >
        {(all) => {
          const rule = all.find((one) => one.id === id);
          const read = rule && readRule(rule.when, rule.then);
          if (!rule)
            return <Missing back="/rules" title={title} text={t('page.catalogue.notHere')} />;
          // A rule that cannot be read is never written.
          if (!read)
            return <Missing back="/rules" title={title} text={t('page.rules.unreadable')} />;
          const value = { title: rule.title, enabled: rule.enabled, rule: read };
          return (
            <Editor
              key={rule.id}
              title={title}
              opened={rule}
              stored={{ version: rule.version, value }}
            />
          );
        }}
      </PageState>
    </div>
  );
}

/** The names a rule is about, when it says so itself. */
function named(value: RuleValue): string[] | undefined {
  const found = value.when.flatMap((one) =>
    one.field === 'name' && (one.op === 'eq' || one.op === 'in')
      ? [one.value].flat().filter((name): name is string => typeof name === 'string' && !!name)
      : [],
  );
  return found.length > 0 ? found : undefined;
}

/** Whom a rule holds for besides those its conditions seem to say: the keys of its words. */
function reach(rule: RuleValue): ('ownKey' | 'ownKeyRole' | 'bySlug' | 'bySlugNot')[] {
  const has = (test: (field: string, op: string) => boolean) =>
    rule.when.some((one) => test(one.field, one.op));
  // A condition on the kind of caller says itself which callers are meant.
  const anyCaller = !has((field) => field === 'caller');
  return [
    ...(anyCaller && has((field) => field.startsWith('user.')) ? (['ownKey'] as const) : []),
    ...(anyCaller && has((field) => field === 'user.role') ? (['ownKeyRole'] as const) : []),
    ...(has((field, op) => field === 'name' && (op === 'eq' || op === 'in'))
      ? (['bySlug'] as const)
      : []),
    ...(has((field, op) => field === 'name' && (op === 'ne' || op === 'not_in'))
      ? (['bySlugNot'] as const)
      : []),
  ];
}

function Editor({
  title,
  opened,
  stored,
}: {
  title: string;
  opened?: Rule;
  stored: Stored<Value>;
}) {
  const member = useMember();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const names = useNames();
  const groups = useGroupNames();
  const refresh = useRefresh();
  const { labels, sentence, outcome } = useRuleWords();
  const draft = useDraft(stored);
  const { value } = draft;
  const [error, setError] = useState<unknown>();
  const at = useFieldError(error);
  const [open, setOpen] = useState<Problem[]>([]);
  const [untitled, setUntitled] = useState(false);
  const about = named(value.rule);

  const conditions = (rule: RuleValue) =>
    rule.when.length === 0 ? t('page.rules.always') : rule.when.map(sentence).join('; ');
  const state = (on: boolean) => t(on ? 'common.on' : 'common.off');
  const thenWords = (rule: RuleValue) => outcome(rule.then) || t('page.rules.thenNothing');

  const fieldError = at('when') ?? at('then') ?? at('then.use_name');

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${besideBar}`}>
      {opened ? (
        <ObjectHeader
          list={{ to: '/rules', label: t('nav.rules') }}
          id={opened.id}
          name={opened.title}
        />
      ) : (
        <ObjectHeader list={{ to: '/rules', label: t('nav.rules') }} name={t('page.rules.add')} />
      )}
      <EffectPanel
        title={t('change.effect')}
        effect={
          <>
            <p className="text-body wrap-anywhere">
              <bdi>{conditions(value.rule)}</bdi>
            </p>
            <p className="text-lead font-semibold wrap-anywhere">
              <bdi>{value.enabled ? thenWords(value.rule) : t('common.off')}</bdi>
            </p>
            <TodayUse names={about} />
            {reach(value.rule).map((key) => (
              <p key={key} className="text-small wrap-anywhere">
                {t(`page.rules.${key}`)}
              </p>
            ))}
            <p className="text-small text-text-muted wrap-anywhere">
              {about
                ? t('page.rules.nameCalls', { names: about.join(', ') })
                : t('page.rules.allCalls')}
            </p>
            {/* Past calls are what Saga kept. */}
            {member.isOn('saga') && (
              <TryPast
                what="rule"
                saved={opened && { id: opened.id, version: stored.version }}
                draft={{ when: value.rule.when, then: value.rule.then, enabled: value.enabled }}
                notes={[
                  ...(opened ? [] : [t('page.past.ruleLast')]),
                  ...(value.enabled ? [] : [t('page.past.ruleOff')]),
                ]}
                limits={[t('page.past.kept_rule')]}
                ready={() => {
                  const found = problems(value.rule);
                  setOpen(found);
                  return found.length === 0;
                }}
              />
            )}
          </>
        }
      >
        <Card>
          <form
            aria-label={title}
            className="flex min-w-0 flex-col gap-4"
            noValidate
            onSubmit={(event) => event.preventDefault()}
          >
            <Field
              label={t('page.rules.title')}
              error={untitled ? t('page.rules.needTitle') : at('title')}
            >
              <Input
                value={value.title}
                maxLength={200}
                onChange={(e) => {
                  setUntitled(false);
                  draft.set({ ...value, title: e.target.value });
                }}
              />
            </Field>
            <Switch
              label={t('page.catalogue.enabled')}
              checked={value.enabled}
              onCheckedChange={(enabled) => draft.set({ ...value, enabled })}
            />
            <RuleBuilder
              key={draft.key}
              value={value.rule}
              onChange={(rule) => {
                setOpen([]);
                draft.set({ ...value, rule });
              }}
              names={names.data ?? []}
              groups={groups}
              // The console has no list of the attributes in tokens; a member types the name.
              attributeNames={[]}
              problems={open}
              labels={labels}
            />
            {fieldError && <p className="text-small text-danger">{fieldError}</p>}
            <Refusal error={error} />
            {names.isError && <Refusal error={names.error} />}
          </form>
        </Card>
      </EffectPanel>
      <IdleBar show={!draft.dirty} isNew={!opened} />
      <Changes
        draft={draft}
        isNew={!opened}
        objectId={opened?.id}
        refresh={refresh}
        onError={setError}
        describe={(one) => [
          { id: 'title', label: t('page.rules.title'), text: one.title },
          { id: 'state', label: t('page.catalogue.state'), text: state(one.enabled) },
          { id: 'when', label: t('page.rules.conditions'), text: conditions(one.rule) },
          { id: 'then', label: t('page.rules.action'), text: thenWords(one.rule) },
        ]}
        action={(before, after) => {
          if (!opened) return t('page.rules.addAction');
          const onlyState =
            before.enabled !== after.enabled &&
            JSON.stringify({ ...before, enabled: after.enabled }) === JSON.stringify(after);
          if (onlyState) return t(after.enabled ? 'page.rules.onAction' : 'page.rules.offAction');
          return t('page.rules.saveAction');
        }}
        ready={() => {
          const found = problems(value.rule);
          setOpen(found);
          setUntitled(!value.title.trim());
          return found.length === 0 && !!value.title.trim();
        }}
        write={async (one, version) => {
          const body = {
            title: one.title.trim(),
            when: one.rule.when,
            then: one.rule.then,
            enabled: one.enabled,
          };
          if (!opened) return { id: await create('rules', body) };
          return await change('rules', opened.id, { ...body, version });
        }}
        onSaved={(answer) => {
          if (!opened) void navigate(answer.id ? `/rules/${answer.id}` : '/rules');
        }}
      />
    </div>
  );
}
