// The traces of a session as one conversation. Each trace gives
// its last model call. A trace is asked for when its part comes near the view.
import { ErrorState, Link } from '@iraven/odin-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';

import { errorLabels, shown } from '../../api/errors';
import { readTrace } from '../../api/hooks/saga';
import type { Span, Trace, Tree } from '../../api/hooks/saga';
import { contentState } from '../trace/content';
import { talks, talkSpan } from '../trace/content';
import { Content } from '../trace/SpanPanel';
import { pathOf, when } from './common';
import { place } from './continuation';
import type { Placed } from './continuation';

/** The bounds of what the page asks for and keeps. */
export const AT_ONCE = 3;
export const MOST_PARTS = 100;
export const MOST_CHARS = 16_000_000;

type Result =
  | { span: Span | undefined; hidden: boolean; truncated: boolean; chars: number }
  | { error: unknown }
  | { full: true };

const size = (span: Span | undefined) => (span?.input?.length ?? 0) + (span?.output?.length ?? 0);

/** Only the span that holds the talk is kept of what was answered. */
function lastCall(tree: Tree): Result {
  // A trace in which nothing asked a model and nothing holds text is said to have no call.
  const found = talkSpan(tree.spans);
  const span = found && talks(found) ? found : undefined;
  return {
    span,
    hidden: !tree.content,
    truncated: tree.truncated === true,
    chars: size(span),
  };
}

function useParts(traces: Trace[]) {
  // The furthest part that has come near the view. All before it are needed to compare.
  const [wanted, setWanted] = useState(-1);
  const [results, setResults] = useState<ReadonlyMap<string, Result>>(new Map());
  // Every trace that was asked for, also once it has answered: an answer that is not yet in the
  // results of this render must not be asked for again.
  const flight = useRef(new Map<string, AbortController>());
  const kept = useRef(0);

  useEffect(() => {
    const running = flight.current;
    return () => {
      for (const one of running.values()) one.abort();
      running.clear();
    };
  }, []);

  useEffect(() => {
    const running = flight.current;
    const full = [...results.values()].some((one) => 'full' in one);
    let busy = [...running.keys()].filter((id) => !results.has(id)).length;
    for (const [index, { trace }] of traces.slice(0, MOST_PARTS).entries()) {
      if (index > wanted || busy >= AT_ONCE || full) break;
      if (results.has(trace) || running.has(trace)) continue;
      const stop = new AbortController();
      running.set(trace, stop);
      busy += 1;
      const done = (result: Result) => {
        if (stop.signal.aborted) return;
        setResults((now) => new Map(now).set(trace, result));
      };
      readTrace(trace, stop.signal).then(
        (tree) => {
          const result = lastCall(tree);
          const chars = 'chars' in result ? result.chars : 0;
          if (stop.signal.aborted) return;
          if (kept.current + chars > MOST_CHARS) return done({ full: true });
          kept.current += chars;
          done(result);
        },
        (error: unknown) => done({ error }),
      );
    }
  }, [traces, wanted, results]);

  return {
    results,
    full: [...results.values()].some((one) => 'full' in one),
    near: (index: number) => setWanted((now) => Math.max(now, index)),
    retry: (trace: string) => {
      flight.current.delete(trace);
      setResults((now) => {
        const next = new Map(now);
        next.delete(trace);
        return next;
      });
    },
  };
}

export function SessionConversation({ traces }: { traces: Trace[] }) {
  const { t } = useTranslation();
  const { results, full, near, retry } = useParts(traces);
  const parts = traces.slice(0, MOST_PARTS);

  // In the order of time, as far as every part before has answered.
  const placed = useMemo(() => {
    const out: (Placed | null)[] = [];
    let history: Placed['history'] = [];
    for (const { trace } of traces.slice(0, MOST_PARTS)) {
      const result = results.get(trace);
      if (!result) break;
      const span = 'span' in result ? result.span : undefined;
      // What is not known, or not whole, is compared with nothing and changes nothing.
      const whole =
        span &&
        contentState(span, Date.now()) === 'shown' &&
        !span.cut?.some((side) => side === 'input' || side === 'unreadable:input');
      if (!whole || (!span.input && !span.output)) {
        out.push(null);
        continue;
      }
      const at = place(history, {
        door: span.door,
        input: span.input ?? '',
        output: span.output ?? '',
      });
      // The first conversation of the session is not a new one.
      out.push(history.length ? at : { ...at, starts: false });
      history = at.history;
    }
    return out;
  }, [traces, results]);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ol className="flex min-w-0 flex-col gap-4">
        {parts.map((trace, index) => (
          <Part
            key={trace.trace}
            trace={trace}
            index={index}
            result={results.get(trace.trace)}
            placed={placed[index]}
            full={full}
            near={near}
            retry={retry}
          />
        ))}
      </ol>
      {traces.length > MOST_PARTS && (
        <p role="note" className="text-body text-text-muted">
          {t('page.sessions.tooMany', { count: MOST_PARTS })}
        </p>
      )}
    </div>
  );
}

interface PartProps {
  trace: Trace;
  index: number;
  result: Result | undefined;
  /** Undefined while a part before has not answered; null when there is nothing to compare. */
  placed: Placed | null | undefined;
  full: boolean;
  near: (index: number) => void;
  retry: (trace: string) => void;
}

function Part({ trace, index, result, placed, full, near, retry }: PartProps) {
  const { t, i18n } = useTranslation();
  const [element, setElement] = useState<HTMLLIElement | null>(null);
  useEffect(() => {
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') return near(index);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        near(index);
      },
      // One view ahead.
      { rootMargin: '100%' },
    );
    observer.observe(element);
    return () => observer.disconnect();
    // near only ever raises a number.
  }, [element, index]);

  const to = pathOf('traces', trace.trace);
  const note = (text: string) => <p className="text-body text-text-muted wrap-anywhere">{text}</p>;
  const body = () => {
    if (!result) return note(full ? t('page.sessions.full') : t('page.sessions.waiting'));
    if ('full' in result) return note(t('page.sessions.full'));
    if ('error' in result) {
      return (
        <ErrorState
          error={shown(i18n, result.error)}
          onRetry={() => retry(trace.trace)}
          labels={errorLabels(t)}
        />
      );
    }
    if (placed === undefined) return note(t('page.sessions.waiting'));
    return (
      <>
        {result.truncated && note(t('page.sessions.cutCalls'))}
        {result.hidden ? (
          note(t('page.sessions.hidden'))
        ) : !result.span ? (
          note(t('page.sessions.noCall'))
        ) : (
          <>
            {placed?.starts && (
              <p className="border-t border-border pt-2 font-medium">{t('page.sessions.new')}</p>
            )}
            <Content trace={trace.trace} span={result.span} from={placed?.from ?? 0} />
          </>
        )}
      </>
    );
  };

  return (
    <li
      ref={setElement}
      data-trace={trace.trace}
      className="flex min-h-(--height-list) min-w-0 flex-col gap-2 rounded-card border border-border p-3"
    >
      <p className="flex min-w-0 flex-wrap items-baseline gap-3 text-small">
        <span className="text-text-muted">{when(t, trace.first_at)}</span>
        {to && (
          <Link asChild>
            <RouterLink to={to}>{t('page.sessions.openTrace')}</RouterLink>
          </Link>
        )}
        <bdi className="min-w-0 wrap-anywhere">{trace.root_name}</bdi>
      </p>
      {body()}
    </li>
  );
}
