import { Field, NumberInput, Textarea } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import type { ScoreConfig, Value } from '../../api/hooks/quality';

export interface Draft {
  value?: Value;
  comment: string;
}

/** The answers that a key or a press can choose: the categories, or yes and no. */
export function choices(config: ScoreConfig): Value[] {
  if (config.type === 'category') return config.categories;
  return config.type === 'boolean' ? [true, false] : [];
}

/** Whether a value is out of the bounds of its score. */
export const outside = ({ type, min, max }: ScoreConfig, value: Value | undefined) =>
  type === 'number' &&
  typeof value === 'number' &&
  ((min !== null && value < min) || (max !== null && value > max));

/** One score to give. With `keys` the first nine answers show the key that chooses them. */
export function ScoreInput({
  config,
  draft,
  onChange,
  keys = false,
}: {
  config: ScoreConfig;
  draft: Draft;
  onChange: (next: Draft) => void;
  keys?: boolean;
}) {
  const { t } = useTranslation();
  const { min, max } = config;
  const bounds =
    min !== null && max !== null
      ? t('page.quality.between', { min, max })
      : min !== null
        ? t('page.quality.atLeast', { min })
        : max !== null
          ? t('page.quality.atMost', { max })
          : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {config.type === 'number' ? (
        <Field
          label={config.name}
          help={[config.description, bounds].filter(Boolean).join(' ')}
          error={outside(config, draft.value) ? bounds : undefined}
        >
          <NumberInput
            value={typeof draft.value === 'number' ? draft.value : null}
            {...(min !== null && { min })}
            {...(max !== null && { max })}
            step="any"
            onValueChange={(next) =>
              onChange(next === null ? { comment: draft.comment } : { ...draft, value: next })
            }
          />
        </Field>
      ) : (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="font-semibold wrap-anywhere">{config.name}</legend>
          {config.description && (
            <p className="text-small text-text-muted wrap-anywhere">{config.description}</p>
          )}
          <div className="flex min-w-0 flex-wrap gap-2">
            {choices(config).map((value, index) => (
              <button
                key={String(value)}
                type="button"
                data-choice
                aria-pressed={draft.value === value}
                onClick={() => onChange({ ...draft, value })}
                className={`inline-flex min-h-control max-w-full cursor-pointer items-center gap-2 rounded-full border px-4 text-body wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  draft.value === value
                    ? 'border-line-control bg-chosen font-semibold'
                    : 'border-border bg-surface-raised font-medium hover:border-line-control hover:bg-quiet-hover'
                }`}
              >
                <bdi>
                  {typeof value === 'boolean'
                    ? t(value ? 'page.rules.yes' : 'page.rules.no')
                    : value}
                </bdi>
                {keys && index < 9 && (
                  <kbd aria-hidden className="font-mono text-small text-text-muted">
                    {index + 1}
                  </kbd>
                )}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <Field label={t('page.quality.commentOn', { name: config.name })}>
        <Textarea
          rows={2}
          maxLength={2000}
          value={draft.comment}
          onChange={(event) => onChange({ ...draft, comment: event.target.value })}
        />
      </Field>
    </div>
  );
}

export const given = (config: string, { value, comment }: Draft) =>
  value === undefined
    ? []
    : [{ config, value, ...(comment.trim() && { comment: comment.trim() }) }];
