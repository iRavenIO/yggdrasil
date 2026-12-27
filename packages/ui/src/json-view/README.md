# JsonView

JSON laid out for reading, as text. `format.ts` writes it without recursion, to a depth of 40 and 100,000 characters; `JsonView.tsx` shows it. A text that is not JSON is shown as it is. Tests and stories stand beside them. Test: `npx vitest run packages/ui/src/json-view`.
