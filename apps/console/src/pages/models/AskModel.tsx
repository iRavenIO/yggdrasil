import { locale } from '../../locale';
// The person's yes to asking the model of a model guard. Nothing with a cost leaves the page but by the
// button here, which names the most it can cost.
import { Button, Dialog, Field, NumberInput } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ownPress } from '../start/press';
import { MOST } from './pastCalls';

export interface AskModelProps {
  /** The name whose model judges. */
  name: string;
  /** The calls that the price found. */
  calls: number;
  /** The most the try can cost, in credits. */
  most: number;
  onYes: (ceiling: number) => void;
  onClose: () => void;
}

export function AskModel({ name, calls, most, onYes, onClose }: AskModelProps) {
  const { t } = useTranslation();
  // The server takes no ceiling below 1.
  const top = Math.min(Math.max(most, 1), Number.MAX_SAFE_INTEGER);
  const [ceiling, setCeiling] = useState<number | null>(top);
  const good = ceiling !== null && Number.isInteger(ceiling) && ceiling >= 1 && ceiling <= top;
  // A model priced 0: there is no limit to choose, and the 1 that the server takes is never spent.
  const free = most === 0;
  const up = Math.min(calls, MOST);
  const number = (n: number) => new Intl.NumberFormat(locale()).format(n);
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.past.model.${key}`, values ?? {});
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={w('ask')}
      labels={{ close: t('common.cancel'), cancel: t('common.cancel') }}
      footer={
        // Not a form: Enter in the field must not be a yes.
        <Button
          variant="primary"
          disabled={!good}
          {...ownPress(() => {
            if (good) onYes(ceiling);
          })}
        >
          {free
            ? w('yesFree')
            : good
              ? w('yes', { count: ceiling, n: number(ceiling) })
              : w('yesNone')}
        </Button>
      }
    >
      <p className="wrap-anywhere">{w('sends', { count: up, n: number(up), name })}</p>
      {calls > MOST && <p>{w('bound', { found: number(calls), most: number(MOST) })}</p>}
      <p>{w('masks')}</p>
      {free ? (
        <p>{w('free')}</p>
      ) : (
        <>
          <p>{w('pays', { count: top, n: number(top) })}</p>
          <Field label={w('ceiling')} error={good ? undefined : w('range', { n: number(top) })}>
            <NumberInput
              inputMode="numeric"
              min={1}
              max={top}
              step={1}
              value={ceiling}
              onValueChange={setCeiling}
            />
          </Field>
        </>
      )}
    </Dialog>
  );
}
