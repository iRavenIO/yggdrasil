import { Button, Card, Link, PageHeader, readRule, State, Switch } from '@iraven/odin-ui';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router';

import { change, order, remove, useNames, useRules } from '../../api/hooks/huginn';
import type { Rule } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { PageState } from '../../shell/states';
import { OnOff, Quiet } from '../access/common';
import { DeleteDialog, Refusal, useWrite } from './common';
import { OrderList } from './OrderList';
import { TryRules } from './TryRules';
import type { Tried } from './TryRules';
import { useRuleWords } from './ruleWords';

export default function Rules({ title }: { title: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const rules = useRules();
  const names = useNames();
  const write = useWrite();
  const { sentence, outcome: said } = useRuleWords();
  const mayWrite = me.can('huginn.names.write');
  const navigate = useNavigate();
  const [tried, setTried] = useState<Tried>();
  const [ending, setEnding] = useState<Rule>();
  // The order as it was dropped, while it is being written.
  const [sent, setSent] = useState<string[]>();

  const move = async (ids: string[]) => {
    if (write.working) return;
    setSent(ids);
    setTried(undefined);
    await write.run(() => order('rules', ids));
    setSent(undefined);
  };
  const add = mayWrite ? (
    <Button variant="primary" onClick={() => void navigate('/rules/new')}>
      {t('page.rules.add')}
    </Button>
  ) : undefined;
  const addFirst = mayWrite && (
    <Button onClick={() => void navigate('/rules/new')}>{t('page.rules.add')}</Button>
  );

  /** What a try found for one rule. */
  const outcome = (rule: Rule) => {
    if (!tried) return null;
    if (tried.matched === rule.id) return <State tone="success">{t('page.rules.matched')}</State>;
    const one = tried.checked.find((c) => c.rule === rule.id);
    if (!one) return <Quiet>{t('page.rules.notLooked')}</Quiet>;
    if (one.unreadable) return <Quiet>{t('page.rules.tryUnreadable')}</Quiet>;
    const at = one.failed_condition;
    const condition = at === undefined ? undefined : readRule(rule.when, rule.then)?.when[at];
    if (at === undefined) return <Quiet>{t('page.rules.notMatched')}</Quiet>;
    return (
      <Quiet>
        {t('page.rules.failed', {
          number: at + 1,
          condition: condition ? sentence(condition) : JSON.stringify(rule.when[at]),
        })}
      </Quiet>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.rules.text')} actions={add} />
      <Refusal error={write.error} />
      <PageState
        query={rules}
        isEmpty={(all) => all.length === 0}
        empty={{ title: t('page.rules.empty'), text: t('page.rules.emptyText'), action: addFirst }}
        shape="table"
        what={t('page.rules.notRead')}
      >
        {(all) => {
          const listed = sent
            ? sent.flatMap((id) => all.filter((r) => r.id === id))
            : [...all].sort((a, b) => a.position - b.position);
          return (
            <Card title={t('page.rules.order')}>
              <OrderList
                items={listed}
                label={title}
                readOnly={!mayWrite}
                onOrder={(ids) => void move(ids)}
                state={(rule) =>
                  // A rule that cannot be read is never written, not even to switch it.
                  mayWrite && readRule(rule.when, rule.then) ? (
                    <Switch
                      label={t('page.rules.onOf', { name: rule.title })}
                      labelHidden
                      checked={rule.enabled}
                      disabled={write.working}
                      onCheckedChange={(enabled) => {
                        setTried(undefined);
                        void write.run(() =>
                          change('rules', rule.id, { enabled, version: rule.version }),
                        );
                      }}
                    />
                  ) : (
                    <OnOff on={rule.enabled} />
                  )
                }
                menu={(rule) => [
                  ...(readRule(rule.when, rule.then)
                    ? [
                        {
                          id: 'edit',
                          label: t('page.catalogue.edit'),
                          onSelect: () => void navigate(`/rules/${rule.id}`),
                        },
                      ]
                    : []),
                  {
                    id: 'delete',
                    label: t('page.catalogue.delete'),
                    danger: true,
                    onSelect: () => setEnding(rule),
                  },
                ]}
              >
                {(rule) => {
                  const read = readRule(rule.when, rule.then);
                  const found = outcome(rule);
                  return (
                    <>
                      <h3 className="min-w-0 wrap-anywhere">
                        {mayWrite && read ? (
                          <Link asChild>
                            <RouterLink className="font-semibold" to={`/rules/${rule.id}`}>
                              {rule.title}
                            </RouterLink>
                          </Link>
                        ) : (
                          <span className="font-semibold">{rule.title}</span>
                        )}
                      </h3>
                      {read ? (
                        <p className="text-text-muted wrap-anywhere">
                          {read.when.length === 0
                            ? t('page.rules.always')
                            : read.when.map((one, index) => (
                                <span key={index}>
                                  {index > 0 && ', '}
                                  <bdi>{sentence(one)}</bdi>
                                </span>
                              ))}
                          <ArrowRight
                            aria-hidden
                            className="mx-2 inline size-4 align-text-bottom"
                          />
                          <span className="sr-only">{t('page.rules.action')} </span>
                          {said(rule.then)}
                        </p>
                      ) : (
                        <>
                          <p className="text-text-muted wrap-anywhere">
                            {t('page.rules.unreadable')}
                          </p>
                          <pre
                            dir="ltr"
                            className="rounded-row bg-well p-3 font-mono text-code break-all whitespace-pre-wrap"
                          >
                            {JSON.stringify({ when: rule.when, then: rule.then }, null, 2)}
                          </pre>
                        </>
                      )}
                      {found && (
                        <div role="status" className="wrap-anywhere">
                          {found}
                        </div>
                      )}
                    </>
                  );
                }}
              </OrderList>
            </Card>
          );
        }}
      </PageState>
      {ending && (
        <DeleteDialog
          name={ending.title}
          text={t('page.rules.deleteText')}
          onClose={() => setEnding(undefined)}
          onDelete={() => remove('rules', ending.id)}
          onDone={() => setTried(undefined)}
        />
      )}
      {names.isError && <Refusal error={names.error} />}
      {!rules.isPending && (
        <TryRules names={(names.data ?? []).map((one) => one.name)} onTried={setTried} />
      )}
    </div>
  );
}
