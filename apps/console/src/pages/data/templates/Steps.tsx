// The steps of a draft, a form for each. A step only adds: none drops or deletes.
import { Button, Field, Input, NumberInput, Select, Switch, Textarea } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import type { Step, StepName } from '../../../api/hooks/templates';

export const stepNames: StepName[] = ['folder', 'note', 'table', 'sql', 'collection', 'move'];

/** A step with only the fields that its kind has. */
export function clean(one: Step): Step {
  const { step, path = '' } = one;
  const statements = (one.statements ?? []).filter((each) => each.trim() !== '');
  switch (step) {
    case 'folder':
      return { step, path };
    case 'note':
      return { step, path, text: one.text ?? '' };
    case 'table':
      return { step, path, statements };
    case 'sql':
      return { step, path, statements, ...(one.unless?.trim() && { unless: one.unless }) };
    case 'collection':
      // With `embed` the server chooses the dimension itself.
      return {
        step,
        path,
        ...(one.embed
          ? { embed: true }
          : one.dimension !== undefined && { dimension: one.dimension }),
        ...(one.distance && { distance: one.distance }),
      };
    case 'move':
      return { step, from: one.from ?? '', to: one.to ?? '' };
  }
}

const shownFields = new Set([
  'step',
  'path',
  'text',
  'statements',
  'unless',
  'embed',
  'embed_name',
  'dimension',
  'distance',
  'from',
  'to',
]);

/** Whether a stored step holds a field that the form does not show, and would lose. */
export const hidden = (one: Step) => Object.keys(one).some((key) => !shownFields.has(key));

const distances = ['cosine', 'dot', 'l2'] as const;

export function Steps(props: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const { t } = useTranslation();
  const { steps, onChange } = props;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {steps.map((step, at) => (
        <OneStep
          key={at}
          number={at + 1}
          step={step}
          onChange={(more) =>
            onChange(steps.map((one, i) => (i === at ? { ...one, ...more } : one)))
          }
          onRemove={() => onChange(steps.filter((_, i) => i !== at))}
        />
      ))}
      <div>
        <Button onClick={() => onChange([...steps, { step: 'folder', path: '' }])}>
          {t('page.templates.addStep')}
        </Button>
      </div>
    </div>
  );
}

interface OneProps {
  number: number;
  step: Step;
  onChange: (more: Partial<Step>) => void;
  onRemove: () => void;
}

function OneStep({ number, step, onChange, onRemove }: OneProps) {
  const { t } = useTranslation();
  const name = step.step;
  const text = (field: 'path' | 'from' | 'to' | 'unless', label: string) => (
    <Field label={label} wide>
      <Input value={step[field] ?? ''} onChange={(e) => onChange({ [field]: e.target.value })} />
    </Field>
  );
  const statements = step.statements?.length ? step.statements : [''];
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-card border border-border p-4">
      <legend className="text-lead font-semibold">{t('page.templates.step', { number })}</legend>
      <Field label={t('page.templates.does', { number })} wide>
        <Select
          value={name}
          onValueChange={(value) =>
            onChange({ step: stepNames.find((one) => one === value) ?? name })
          }
          options={stepNames.map((one) => ({
            value: one,
            label: t(`page.templates.steps.${one}`),
          }))}
        />
      </Field>
      {name === 'move' ? (
        <>
          {text('from', t('page.templates.from', { number }))}
          {text('to', t('page.templates.to', { number }))}
        </>
      ) : (
        text('path', t('page.templates.path', { number }))
      )}
      {name === 'note' && (
        <Field label={t('page.templates.text', { number })} wide>
          <Textarea value={step.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} />
        </Field>
      )}
      {(name === 'table' || name === 'sql') && (
        <>
          {statements.map((statement, at) => (
            <Field
              key={at}
              label={t('page.templates.statement', { number, statement: at + 1 })}
              wide
            >
              <Textarea
                value={statement}
                spellCheck={false}
                onChange={(e) =>
                  onChange({
                    statements: statements.map((one, i) => (i === at ? e.target.value : one)),
                  })
                }
              />
            </Field>
          ))}
          <div>
            <Button onClick={() => onChange({ statements: [...statements, ''] })}>
              {t('page.templates.addStatement', { number })}
            </Button>
          </div>
        </>
      )}
      {name === 'sql' && text('unless', t('page.templates.unless', { number }))}
      {name === 'collection' && (
        <>
          <Switch
            label={t('page.templates.embed', { number })}
            checked={step.embed ?? false}
            onCheckedChange={(embed) => onChange({ embed })}
          />
          {!step.embed && (
            <Field label={t('page.templates.dimension', { number })}>
              <NumberInput
                value={step.dimension ?? null}
                onValueChange={(value) => onChange({ dimension: value ?? undefined })}
              />
            </Field>
          )}
          <Field label={t('page.templates.distance', { number })}>
            <Select
              value={step.distance ?? '-'}
              onValueChange={(value) =>
                onChange({ distance: distances.find((one) => one === value) })
              }
              options={['-', ...distances].map((one) => ({
                value: one,
                label: one === '-' ? t('page.templates.usual') : one,
              }))}
            />
          </Field>
        </>
      )}
      <div>
        <Button onClick={onRemove}>{t('page.templates.removeStep', { number })}</Button>
      </div>
    </fieldset>
  );
}
