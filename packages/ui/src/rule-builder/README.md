# RuleBuilder

The `when` and `then` of a rule, exactly as the gateway (`huginn`) takes them.

- `rules.ts`: the fields, the operators each takes, the types of the values. `readRule` answers `null` for a rule the console cannot read (a newer version); such a rule is shown and never written. `problems` says what is not finished.
- `RuleBuilder.tsx` and `ConditionRow.tsx`: the form. It holds no rule of its own.
- `words.ts`: the English defaults of `labels`.

Test with `npx vitest run packages/ui/src/rule-builder`.
