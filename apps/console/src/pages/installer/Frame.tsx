// The frame of the installer: the steps at the side, and on a phone one line that says which it is.
import { Logo } from '@iraven/odin-ui';
import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { Installation } from '../../api/hooks/install';
import { useOrder } from './steps';
import { startPage, useIsOn } from '../../api/products';
import type { StepId } from './steps';
import { WayOn } from './common';

/** The owner and the steps of this installation. */
function useAll(): readonly (StepId | 'owner')[] {
  return ['owner', ...useOrder()];
}
const nowhere = { done: false };

export function Frame({
  current,
  steps = {},
  end,
  children,
}: {
  /** The present step. Without it the steps are not shown: who sees this may not do them. */
  current?: StepId | 'owner';
  steps?: NonNullable<Installation['steps']>;
  end?: ReactNode;
  children: ReactNode;
}) {
  const all = useAll();
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-background text-text md:flex-row">
      <header className="min-w-0 shrink-0 md:w-(--width-cell) md:bg-frame">
        <div className="flex min-h-7 min-w-0 flex-wrap items-center justify-between gap-3 px-4 pt-4 md:sticky md:top-0 md:h-dvh md:flex-col md:flex-nowrap md:items-stretch md:justify-start md:gap-5 md:overflow-y-auto md:px-3 md:py-5">
          <h1
            className={`min-w-0 items-center gap-2 px-0 font-display text-name font-bold md:flex md:px-3 ${current ? 'max-md:sr-only' : 'flex'}`}
          >
            <Logo small />
            <span className="min-w-0 wrap-anywhere">{t('page.install.title')}</span>
          </h1>
          {current && (
            <>
              <p className="flex min-h-control items-center text-body text-text-muted md:hidden">
                {t('page.install.at', { position: all.indexOf(current) + 1, of: all.length })}
              </p>
              <div className="min-w-0 max-md:hidden">
                <List current={current} steps={steps} />
              </div>
            </>
          )}
          {end && <div className="max-md:-me-4 md:-ms-1 md:mt-auto">{end}</div>}
        </div>
      </header>
      <main className="flex min-w-0 grow flex-col px-4 pt-4 md:px-7 md:pt-7">
        {/* What takes the focus is not left under the foot. */}
        <div className="flex min-w-0 max-w-(--width-read) grow flex-col gap-5 [&_:is(input,button)]:scroll-mb-8">
          <WayOn.Provider value={nowhere}>{children}</WayOn.Provider>
        </div>
      </main>
    </div>
  );
}

/** The steps: a tick in the ring of what is done, the ground of what is chosen on the present one. */
function List({
  current,
  steps,
}: {
  current: StepId | 'owner';
  steps: NonNullable<Installation['steps']>;
}) {
  const { t } = useTranslation();
  const all = useAll();
  const at = all.indexOf(current);
  return (
    <>
      <p role="status" className="sr-only">
        {t('page.install.position', {
          position: at + 1,
          of: all.length,
          name: t(`page.install.step.${current}`),
        })}
      </p>
      <ol aria-label={t('page.install.steps')} className="flex min-w-0 flex-col gap-1">
        {all.map((id, n) => {
          const now = id === current;
          // The owner is there before any other step can be seen.
          const done = id === 'owner' ? at > 0 : (id !== 'done' && steps[id]?.done) || false;
          return (
            <li
              key={id}
              aria-current={now ? 'step' : undefined}
              className={`flex min-h-control min-w-0 items-center gap-3 rounded-(--radius-tabs) px-3 py-1 text-body ${
                now ? 'bg-chosen font-semibold text-text' : done ? 'text-text-muted' : 'text-text-3'
              }`}
            >
              <span
                aria-hidden
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-small ${
                  now
                    ? 'border-current'
                    : done
                      ? 'border-line-control bg-chosen text-primary-on-surface'
                      : 'border-line-control'
                }`}
              >
                {done && !now ? <Check className="size-3" /> : n + 1}
              </span>
              <span className="min-w-0 wrap-anywhere">
                {t(`page.install.step.${id}`)}
                <span className="sr-only">
                  {' '}
                  {t(
                    now ? 'page.install.current' : done ? 'page.install.done' : 'page.install.todo',
                  )}
                </span>
                {steps[id]?.locked && (
                  <span className="block text-small font-regular">{t('page.install.locked')}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** What this step asks, and why. It takes the focus when the step changes, so that it is read out. */
export function Question({ id, focus = false }: { id: StepId | 'owner'; focus?: boolean }) {
  const { t } = useTranslation();
  const isOn = useIsOn();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [id, focus]);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h2
        ref={heading}
        tabIndex={-1}
        className="min-w-0 font-display text-page font-bold wrap-anywhere outline-none"
      >
        {t(`page.install.ask.${id}`)}
      </h2>
      <p className="min-w-0 text-body wrap-anywhere text-text-muted">
        {id === 'done' && !startPage(isOn)
          ? t('page.install.why.doneOverview')
          : t(`page.install.why.${id}`, { address: window.location.origin })}
      </p>
    </div>
  );
}
