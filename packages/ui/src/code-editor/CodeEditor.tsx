import { say } from '../say';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { json, jsonLanguage } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { sql } from '@codemirror/lang-sql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useMemo, useRef, useState } from 'react';
import { errorText, label as labelText, mutedText } from '../classes';
import { cn } from '../cn';

export type CodeLanguage = 'json' | 'sql' | 'markdown' | 'text';

export interface CodeEditorProps {
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  language?: CodeLanguage;
  readOnly?: boolean;
  disabled?: boolean;
  error?: string;
  labels?: { leave?: string; invalidJson?: (line: number) => string };
}

const languages: Record<CodeLanguage, () => Extension> = {
  json,
  sql: () => sql(),
  markdown: () => markdown(),
  text: () => [],
};

// CodeMirror's own style sheet. In a shadow root it is an adopted sheet, which the content security
// policy allows; in the document it would be a style element, which is refused.
const look = [
  EditorView.theme({
    '&': { fontSize: 'var(--text-code)', color: 'var(--color-text)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      fontFamily: 'var(--font-mono)',
      lineHeight: 'var(--text-code--line-height)',
      maxHeight: 'var(--height-editor)',
    },
    '.cm-content': { minHeight: 'calc(var(--space-8) * 2)', caretColor: 'var(--color-text)' },
    '.cm-gutters': {
      backgroundColor: 'var(--color-card)',
      color: 'var(--color-text-muted)',
      borderColor: 'var(--color-border)',
    },
  }),
  syntaxHighlighting(
    HighlightStyle.define([
      {
        tag: [tags.keyword, tags.propertyName, tags.link],
        color: 'var(--color-info)',
      },
      { tag: tags.string, color: 'var(--color-success)' },
      { tag: [tags.number, tags.bool, tags.null], color: 'var(--color-info)' },
      { tag: [tags.comment, tags.meta], color: 'var(--color-text-muted)' },
      { tag: [tags.heading, tags.strong], fontWeight: 'var(--font-weight-semibold)' },
      { tag: tags.emphasis, fontStyle: 'italic' },
    ]),
  ),
];

/** The line of the first mistake, or undefined when the text is JSON or empty. */
function mistake(text: string): number | undefined {
  if (!text.trim()) return undefined;
  try {
    JSON.parse(text);
    return undefined;
  } catch {
    let at = text.length;
    jsonLanguage.parser.parse(text).iterate({
      enter: (node) => {
        if (node.type.isError) at = Math.min(at, node.from);
      },
    });
    return text.slice(0, at).split('\n').length;
  }
}

export function CodeEditor({
  label,
  value,
  defaultValue = '',
  onValueChange,
  language = 'text',
  readOnly = false,
  disabled = false,
  error,
  labels,
}: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const config = useMemo(() => new Compartment(), []);
  const [text, setText] = useState(value ?? defaultValue);
  const changed = useRef(onValueChange);
  const current = value ?? text;
  const line = language === 'json' ? mistake(current) : undefined;
  const invalid = line === undefined ? undefined : (labels?.invalidJson ?? defaultInvalid)(line);
  const hint = labels?.leave ?? say('Press Escape, then Tab, to leave the editor');
  const fixed = readOnly || disabled;

  useEffect(() => {
    changed.current = onValueChange;
  });

  useEffect(() => {
    const shadow = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: 'open' });
    const editor = new EditorView({
      root: shadow,
      parent: shadow,
      state: EditorState.create({
        doc: current,
        extensions: [
          config.of([]),
          lineNumbers(),
          history(),
          EditorView.lineWrapping,
          look,
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            const next = update.state.doc.toString();
            setText(next);
            changed.current?.(next);
          }),
        ],
      }),
    });
    view.current = editor;
    return () => editor.destroy();
    // One editor for the life of the component; the effects below keep it up to date.
  }, []);

  const fault = error || invalid;
  const wrong = Boolean(fault);
  // Said on the editor itself: aria-describedby cannot point out of the shadow root.
  const description = [fault, fixed ? undefined : hint].filter(Boolean).join('. ');
  useEffect(() => {
    view.current!.dispatch({
      effects: config.reconfigure([
        languages[language](),
        EditorState.readOnly.of(fixed),
        // Tab indents only where something can be typed.
        keymap.of([...(fixed ? [] : [indentWithTab]), ...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({
          'aria-label': label,
          ...(description && { 'aria-description': description }),
          ...(readOnly && { 'aria-readonly': 'true' }),
          ...(disabled && { 'aria-disabled': 'true', tabindex: '-1' }),
          ...(wrong && { 'aria-invalid': 'true' }),
        }),
        EditorView.editable.of(!disabled),
      ]),
    });
  }, [config, language, fixed, readOnly, disabled, label, description, wrong]);

  useEffect(() => {
    const editor = view.current!;
    if (value === undefined || value === editor.state.doc.toString()) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
  }, [value]);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {/* The editor names itself; a label element cannot reach into its shadow root. */}
      <span className={labelText} onClick={() => view.current?.focus()}>
        {label}
      </span>
      <div
        ref={host}
        className={cn(
          'min-w-0 rounded-row border bg-field focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus',
          wrong ? 'border-danger' : 'border-line-control',
          disabled && 'opacity-60',
        )}
      />
      {!fixed && <p className={mutedText}>{hint}</p>}
      {fault && (
        <p role="alert" className={errorText}>
          {fault}
        </p>
      )}
    </div>
  );
}

const defaultInvalid = (line: number) => say('This is not valid JSON (line {{line}})', { line });
