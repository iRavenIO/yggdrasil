// A note as it will read, for headings, lists, quotes, code and emphasis. It is made of elements of
// React and never of markup, and it holds no link and no picture: where one leads is written out. A
// rule here never looks back, so a note made to be slow is not.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { plain } from './names';

const mostBlocks = 1_000;
const mostPieces = 5_000;

type Block =
  | { is: 'head'; level: number; text: string }
  | { is: 'code' | 'quote' | 'text'; text: string }
  | { is: 'list'; counted: boolean; items: { number: number; text: string }[] };

const item = /^\s{0,12}(?:[-*+]|(\d{1,9})[.)])\s+(.*)$/;

function blocks(text: string): { all: Block[]; whole: boolean } {
  const lines = text.split(/\r\n|\n|\r/);
  const all: Block[] = [];
  let at = 0;
  /** The lines up to the end, or up to the one that ends them. */
  const until = (ends: (line: string) => boolean) => {
    const from = at;
    while (at < lines.length && !ends(lines[at]!)) at += 1;
    const found = lines.slice(from, at).join('\n');
    at += 1;
    return found;
  };
  if (lines[0] === '---' && lines.indexOf('---', 1) > 0) {
    at = 1;
    all.push({ is: 'code', text: until((line) => line === '---') });
  }
  while (at < lines.length) {
    if (all.length === mostBlocks) return { all, whole: false };
    const line = lines[at]!;
    const before = all.at(-1);
    const joins = at > 0 && lines[at - 1] !== '';
    const head = /^(#{1,6})\s+(.*)$/.exec(line);
    const listed = item.exec(line);
    // Only the name of a language may stand after the signs: anything longer is text to be seen.
    if (/^(```|~~~)[^`]{0,40}$/.test(line)) {
      const fence = line.slice(0, 3);
      at += 1;
      all.push({ is: 'code', text: until((one) => one.startsWith(fence)) });
      continue;
    }
    if (head) all.push({ is: 'head', level: head[1]!.length, text: head[2]! });
    else if (listed) {
      const counted = listed[1] !== undefined;
      const one = { number: Number(listed[1] ?? 0), text: listed[2]! };
      if (before?.is === 'list' && before.counted === counted) before.items.push(one);
      else all.push({ is: 'list', counted, items: [one] });
    } else if (line.trim()) {
      const quote = line.startsWith('>');
      const said = quote ? line.replace(/^>\s?/, '') : line;
      const kind = quote ? 'quote' : 'text';
      if (joins && before?.is === kind) before.text += `\n${said}`;
      else all.push({ is: kind, text: said });
    }
    at += 1;
  }
  return { all, whole: true };
}

/** Finds the next place of each sign without reading a stretch of the text twice. */
function finder(text: string) {
  const known = new Map<string, number>();
  return (sign: string, from: number) => {
    const last = known.get(sign);
    if (last !== undefined && (last === -1 || last >= from)) return last;
    const found = text.indexOf(sign, from);
    known.set(sign, found);
    return found;
  };
}

/** Emphasis and code inside a line. `left` counts down over the whole note. */
function inline(text: string, left: { pieces: number }): ReactNode[] {
  const next = finder(text);
  const out: ReactNode[] = [];
  let from = 0;
  let at = 0;
  const add = (one: ReactNode, end: number) => {
    if (from < at) out.push(text.slice(from, at));
    out.push(one);
    left.pieces -= 1;
    at = end;
    from = end;
  };
  while (at < text.length && left.pieces > 0) {
    const sign = text[at]!;
    if (sign === '`') {
      const end = next('`', at + 1);
      if (end > at + 1) {
        add(<code key={at}>{text.slice(at + 1, end)}</code>, end + 1);
        continue;
      }
    } else if (sign === '*') {
      const two = text[at + 1] === '*';
      const start = at + (two ? 2 : 1);
      const end = next(two ? '**' : '*', start);
      const said = end > start ? text.slice(start, end) : '';
      if (said && said.trim() === said) {
        add(two ? <strong key={at}>{said}</strong> : <em key={at}>{said}</em>, end + (two ? 2 : 1));
        continue;
      }
      // Both signs of a pair that emphasises nothing are passed at once.
      if (two) at += 1;
    } else if (sign === '[' || (sign === '!' && text[at + 1] === '[')) {
      const start = at + (sign === '!' ? 2 : 1);
      const close = next('](', start);
      const end = close > start ? next(')', close) : -1;
      const label = end > 0 && close - start <= 1_000 ? text.slice(start, close) : '';
      if (label && !label.includes('[') && end - close <= 4_000) {
        add(`${label} (${text.slice(close + 2, end)})`, end + 1);
        continue;
      }
    }
    at += 1;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}

/** One step below the heading above it, wherever the note begins. */
function depths(all: Block[]) {
  const open: number[] = [];
  return all.map((one) => {
    if (one.is !== 'head') return 0;
    while (open.length && open.at(-1)! >= one.level) open.pop();
    open.push(one.level);
    return Math.min(open.length, 3);
  });
}

const headings = [
  { Tag: 'h4', look: 'text-lead font-semibold' },
  { Tag: 'h5', look: 'text-body font-semibold' },
  { Tag: 'h6', look: 'text-body font-medium' },
] as const;

export function Preview({ text }: { text: string }) {
  const { t } = useTranslation();
  const { all, whole } = blocks(plain(text, true));
  const depth = depths(all);
  const left = { pieces: mostPieces };
  const shown = all.map((one, n) => {
    if (one.is === 'head') {
      const { Tag, look } = headings[depth[n]! - 1]!;
      return (
        <Tag key={n} dir="auto" className={look}>
          {inline(one.text, left)}
        </Tag>
      );
    }
    if (one.is === 'code') {
      return (
        <pre
          key={n}
          dir="ltr"
          className="rounded-row bg-well p-3 font-mono text-code whitespace-pre-wrap wrap-anywhere"
        >
          {one.text}
        </pre>
      );
    }
    if (one.is === 'quote') {
      return (
        <blockquote
          key={n}
          dir="auto"
          className="border-s-2 border-border ps-3 whitespace-pre-wrap"
        >
          {inline(one.text, left)}
        </blockquote>
      );
    }
    if (one.is === 'list') {
      const Tag = one.counted ? 'ol' : 'ul';
      return (
        <Tag key={n} className={one.counted ? 'list-decimal ps-6' : 'list-disc ps-6'}>
          {one.items.map((line, i) => (
            <li key={i} dir="auto" {...(one.counted && { value: line.number })}>
              {inline(line.text, left)}
            </li>
          ))}
        </Tag>
      );
    }
    return (
      <p key={n} dir="auto" className="whitespace-pre-wrap">
        {inline(one.text, left)}
      </p>
    );
  });
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-4 text-body wrap-anywhere">
      {shown}
      {!whole && <p className="text-text-muted">{t('page.data.preview.ends')}</p>}
    </div>
  );
}
