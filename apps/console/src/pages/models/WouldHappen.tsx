import { Button, Checkbox, Field, NumberInput, Select } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Name } from '../../api/hooks/huginn';
import { choose } from './choose';
import type { Call, Catalogue, Chosen } from './choose';
import { priceText } from './money';

/** The candidates of a described call for a name, in order. Worked out here; nothing is sent. */
export function WouldHappen({
  name,
  after,
  catalogue,
  healthFailed,
  healthPending,
}: {
  name: Name;
  /** The name with a change that is not saved: both orders are shown. */
  after?: Name;
  catalogue: Catalogue;
  healthFailed: boolean;
  healthPending: boolean;
}) {
  const { t, i18n } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) => t(`page.would.${key}`, values ?? {});
  const doors = [...new Set(catalogue.models.flatMap((m) => m.doors ?? []))];
  const [door, setDoor] = useState('');
  const [stream, setStream] = useState(false);
  const [input, setInput] = useState<number | null>(1000);
  const [output, setOutput] = useState<number | null>(1000);
  const [changing, setChanging] = useState(false);
  // The time the question is asked: a route left out for a while comes back after it.
  const [at] = useState(() => Date.now());
  const chosenDoor = door || doors[0] || '';
  // Answered at once: the usual figures until somebody changes them.
  const call: Call = { door: chosenDoor, stream, input: input ?? 0, output: output ?? 0 };
  const result: Chosen | undefined = healthPending ? undefined : choose(name, catalogue, call, at);
  const changed = after && !healthPending ? choose(after, catalogue, call, at) : undefined;

  const providerOf = (id: string) => catalogue.providers.find((p) => p.id === id)?.name ?? id;
  const route = (one: Chosen['left'][number]['route']) =>
    t('page.models.route', {
      provider: providerOf(one.provider_id),
      model: one.upstream_model,
    });
  const first = (changed ?? result)?.order[0];
  const policies = [
    (after ?? name).policy,
    ...catalogue.models
      .filter((m) => name.models.some((n) => n.model === m.id))
      .map((m) => m.policy),
  ];

  const candidates = (of: Chosen, label: string) =>
    of.order.length === 0 ? (
      <p className="font-medium">{w('none')}</p>
    ) : (
      <ol aria-label={label} className="list-decimal ps-6 text-body">
        {of.order.map((one) => (
          <li key={one.route.id} className="wrap-anywhere">
            <bdi>
              {w('line', {
                model: one.model.slug,
                // A model is not named twice: then the provider alone says the route.
                route:
                  one.route.upstream_model === one.model.slug
                    ? providerOf(one.route.provider_id)
                    : route(one.route),
                cost: priceText(one.cost),
              })}
            </bdi>
          </li>
        ))}
      </ol>
    );

  return (
    <section aria-label={w('title')} className="flex min-w-0 flex-col gap-3">
      <p className="text-small text-text-muted">{w('estimate')}</p>
      {!name.enabled && <p className="text-body">{w('nameOff')}</p>}
      {healthFailed && <p className="text-body">{w('noHealth')}</p>}
      {result && (
        <div role="status" className="flex min-w-0 flex-col gap-2">
          {/* A split starts elsewhere than the console can know; a name that is off serves nothing. */}
          {first && name.enabled && !policies.includes('split') && (
            <p className="text-lead font-semibold wrap-anywhere">
              {w('first', { model: first.model.slug })}
            </p>
          )}
          {changed && <h3 className="font-semibold">{w('now')}</h3>}
          {candidates(result, w('order'))}
          {changed && (
            <>
              <h3 className="font-semibold">{w('after')}</h3>
              {candidates(changed, w('orderAfter'))}
            </>
          )}
          {policies.includes('split') && <p className="text-body">{w('split')}</p>}
          {policies.includes('fastest') && <p className="text-body">{w('fastest')}</p>}
          {result.left.length > 0 && (
            <ul aria-label={w('left')} className="text-body">
              {result.left.map((one) => (
                <li key={one.route.id} className="wrap-anywhere">
                  {w('leftOut', { route: route(one.route), why: w(`why_${one.why}`) })}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button
        variant="quiet"
        aria-expanded={changing}
        className="self-start"
        onClick={() => setChanging(!changing)}
      >
        {w('change')}
      </Button>
      {changing && (
        <div className="flex min-w-0 flex-col gap-3">
          <Field label={t('page.rules.field.door')}>
            <Select
              value={chosenDoor}
              onValueChange={setDoor}
              options={doors.map((value) => ({ value, label: value }))}
            />
          </Field>
          <Checkbox
            label={t('page.rules.field.stream')}
            checked={stream}
            onCheckedChange={(on) => setStream(on === true)}
          />
          <Field label={t('page.rules.field.input_tokens')}>
            <NumberInput value={input} min={0} onValueChange={setInput} />
          </Field>
          <Field label={w('output')}>
            <NumberInput value={output} min={0} onValueChange={setOutput} />
          </Field>
        </div>
      )}
      <p className="text-small text-text-muted">
        {w('figures', {
          input: (input ?? 0).toLocaleString(i18n.language),
          output: (output ?? 0).toLocaleString(i18n.language),
        })}
      </p>
    </section>
  );
}
