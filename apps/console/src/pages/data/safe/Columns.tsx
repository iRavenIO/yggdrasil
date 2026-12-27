// The columns of a section of rows: which of the table's are shown, in what order, and how each is
// read and written.
import { Button, Checkbox, Field, Input, Select, SortableList } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import type { ViewColumn } from '../../../api/hooks/muninn';
import { inputs, languages } from './draft';
import { inputOf, titleOf } from './template';
import type { Column } from './template';

interface ColumnsProps {
  columns: ViewColumn[];
  /** Of the chosen table; empty when it is not known. */
  known: Column[];
  readOnly: boolean;
  onChange: (columns: ViewColumn[]) => void;
  /** What was refused of the whole list. */
  whole: string | undefined;
  /** What was refused of the column of this name. */
  problem: (name: string) => string | undefined;
}

export function Columns({ columns, known, readOnly, onChange, whole, problem }: ColumnsProps) {
  const { t } = useTranslation();
  const set = (at: number, more: Partial<ViewColumn>) =>
    onChange(columns.map((one, i) => (i === at ? { ...one, ...more } : one)));
  const rest = known.filter((one) => !columns.some((each) => each.name === one.name));
  const add = (name: string, type: string) =>
    onChange([
      ...columns,
      { name, label: { en: titleOf(name) }, input: inputOf(type), in_list: true },
    ]);
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="text-lead font-semibold">{t('page.safeDesign.columns')}</legend>
      {whole && (
        <p role="alert" className="text-body text-danger wrap-anywhere">
          {whole}
        </p>
      )}
      <SortableList
        label={t('page.safeDesign.columns')}
        readOnly={readOnly}
        items={columns.map((one) => ({ id: one.name, name: one.name }))}
        onOrder={(ids) => onChange(ids.flatMap((id) => columns.filter((one) => one.name === id)))}
        labels={{
          up: (name) => t('page.safeDesign.up', { name }),
          down: (name) => t('page.safeDesign.down', { name }),
        }}
      >
        {(item) => {
          const at = columns.findIndex((one) => one.name === item.id);
          const column = columns[at]!;
          const chosen = column.input === 'choice' || column.input === 'many_choices';
          const name = column.name;
          const flag = (key: 'required' | 'read_only' | 'in_list') => (
            <Checkbox
              label={t(`page.safeDesign.flag.${key}`, { name })}
              checked={column[key] ?? false}
              onCheckedChange={(on) => set(at, { [key]: on === true })}
            />
          );
          return (
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-body font-semibold wrap-anywhere">{name}</p>
              {languages.map((language) => (
                <Field
                  key={language}
                  label={t('page.safeDesign.labelIn', {
                    name,
                    language: language.toUpperCase(),
                  })}
                  wide
                >
                  <Input
                    value={column.label[language] ?? ''}
                    onChange={(event) =>
                      set(at, { label: { ...column.label, [language]: event.target.value } })
                    }
                  />
                </Field>
              ))}
              <Field label={t('page.safeDesign.input', { name })} wide>
                <Select
                  value={column.input}
                  onValueChange={(value) =>
                    set(at, { input: inputs.find((one) => one === value) ?? 'text' })
                  }
                  options={inputs.map((one) => ({
                    value: one,
                    label: t(`page.safeDesign.inputs.${one}`),
                  }))}
                />
              </Field>
              <div className="flex flex-wrap gap-4">
                {flag('required')}
                {flag('read_only')}
                {flag('in_list')}
              </div>
              {chosen && (
                <Choices
                  column={name}
                  choices={column.choices ?? []}
                  onChange={(choices) => set(at, { choices })}
                />
              )}
              {problem(name) && (
                <p role="alert" className="text-body text-danger wrap-anywhere">
                  {problem(name)}
                </p>
              )}
              <div>
                <Button onClick={() => onChange(columns.filter((_, i) => i !== at))}>
                  {t('page.safeDesign.leaveOut', { name })}
                </Button>
              </div>
            </div>
          );
        }}
      </SortableList>
      {rest.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {rest.map((one) => (
            <Button key={one.name} onClick={() => add(one.name, one.type)}>
              {t('page.safeDesign.show', { name: one.name })}
            </Button>
          ))}
        </div>
      )}
    </fieldset>
  );
}

type Choice = NonNullable<ViewColumn['choices']>[number];

function Choices(props: { column: string; choices: Choice[]; onChange: (c: Choice[]) => void }) {
  const { t } = useTranslation();
  const { column, choices, onChange } = props;
  const set = (at: number, more: Partial<Choice>) =>
    onChange(choices.map((one, i) => (i === at ? { ...one, ...more } : one)));
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {choices.map((choice, at) => (
        <div key={at} className="flex flex-wrap items-end gap-2">
          <Field label={t('page.safeDesign.choiceValue', { column, number: at + 1 })}>
            <Input value={choice.value} onChange={(e) => set(at, { value: e.target.value })} />
          </Field>
          {languages.map((language) => (
            <Field
              key={language}
              label={t('page.safeDesign.choiceLabel', {
                column,
                number: at + 1,
                language: language.toUpperCase(),
              })}
            >
              <Input
                value={choice.label[language] ?? ''}
                onChange={(e) =>
                  set(at, { label: { ...choice.label, [language]: e.target.value } })
                }
              />
            </Field>
          ))}
          <Button onClick={() => onChange(choices.filter((_, i) => i !== at))}>
            {t('page.safeDesign.removeChoice', { column, number: at + 1 })}
          </Button>
        </div>
      ))}
      <div>
        <Button onClick={() => onChange([...choices, { value: '', label: {} }])}>
          {t('page.safeDesign.addChoice', { column })}
        </Button>
      </div>
    </div>
  );
}
