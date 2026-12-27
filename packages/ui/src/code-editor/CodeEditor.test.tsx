// @vitest-environment jsdom
import { EditorView } from '@codemirror/view';
import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { CodeEditor } from './CodeEditor';

const shadow = (container: HTMLElement) =>
  [...container.querySelectorAll('div')].find((d) => d.shadowRoot)!.shadowRoot!;
const content = (container: HTMLElement) =>
  shadow(container).querySelector<HTMLElement>('.cm-content')!;

it('names itself and is left by Escape then Tab', () => {
  const { container } = render(<CodeEditor label="Body" />);
  const editor = content(container);
  expect(editor.getAttribute('aria-label')).toBe('Body');
  expect(editor.getAttribute('aria-description')).toBe(
    'Press Escape, then Tab, to leave the editor',
  );
  // false means that the editor took the key.
  expect(fireEvent.keyDown(editor, { key: 'Tab', keyCode: 9 })).toBe(false);
  fireEvent.keyDown(editor, { key: 'Escape', keyCode: 27 });
  expect(fireEvent.keyDown(editor, { key: 'Tab', keyCode: 9 })).toBe(true);
});

it('does not take Tab when it is read only', () => {
  const { container } = render(<CodeEditor label="Body" readOnly defaultValue="a" />);
  const editor = content(container);
  expect(editor.getAttribute('aria-readonly')).toBe('true');
  expect(fireEvent.keyDown(editor, { key: 'Tab', keyCode: 9 })).toBe(true);
  expect(EditorView.findFromDOM(editor)!.state.readOnly).toBe(true);
});

it('says in words that the JSON is not valid, and on which line', () => {
  const change = vi.fn();
  const { container } = render(<CodeEditor label="Body" language="json" onValueChange={change} />);
  expect(screen.queryByRole('alert')).toBeNull();
  const view = EditorView.findFromDOM(content(container))!;
  act(() => view.dispatch({ changes: { from: 0, insert: '{\n "a": }' } }));
  expect(change).toHaveBeenLastCalledWith('{\n "a": }');
  expect(screen.getByRole('alert').textContent).toBe('This is not valid JSON (line 2)');
  expect(content(container).getAttribute('aria-invalid')).toBe('true');
  const said = () => content(container).getAttribute('aria-description');
  expect(said()).toContain('This is not valid JSON (line 2)');
  act(() => view.dispatch({ changes: { from: 7, insert: '1' } }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(said()).not.toContain('not valid');
});

it('follows a given value', () => {
  const { container, rerender } = render(<CodeEditor label="Body" value="one" />);
  rerender(<CodeEditor label="Body" value="two" />);
  expect(content(container).textContent).toBe('two');
});

// The content security policy refuses a style element; a sheet made by the program is allowed.
it('styles itself with an adopted sheet and no style element', () => {
  const { container } = render(<CodeEditor label="Body" />);
  expect(shadow(container).querySelector('style')).toBeNull();
  expect(document.querySelector('style')).toBeNull();
  expect(shadow(container).adoptedStyleSheets.length).toBe(1);
});

it('gives the hint no id that nothing refers to', () => {
  const { container } = render(<CodeEditor label="Body" />);
  for (const element of container.querySelectorAll('[id]')) {
    expect(document.querySelector(`[aria-describedby~="${element.id}"]`)).not.toBeNull();
  }
  expect(screen.getByText('Press Escape, then Tab, to leave the editor')).toBeTruthy();
});
