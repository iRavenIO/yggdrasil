# CodeEditor

An editor for JSON, SQL, Markdown or plain text. For one line take [Input](../input/README.md); for a few lines of prose [Textarea](../textarea/README.md). To show JSON only take [JsonView](../json-view/README.md).

```tsx
import { CodeEditor } from '@iraven/odin-ui';

export const Example = () => <CodeEditor label="Body" language="json" defaultValue="{}" />;
```

- It names itself with `label`. Do not put it in a `Field`.
- `language` is `json`, `sql`, `markdown` or `text` (default). With `json` it says the line of the first mistake; `labels.invalidJson` words it.
- Tab indents, so Escape and then Tab leaves it. `labels.leave` says so to the person. A read only or disabled editor does not take Tab.
- CodeMirror runs in a shadow root and takes its styles as a constructed sheet, because the content security policy refuses style elements.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/code-editor/`.

Not finished: no page uses it yet.

Rules that hold for all components: [packages/ui](../../README.md).
