# Model pages

The services that run models, the models, the names programs ask for, rules, guards and health. All talk to Huginn.

| File                    | Address                                           | What it does                                                              |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| `Providers.tsx`         | `/console/providers`, `/console/providers/:id`    | providers, their secret, limits and budget; adds a model the driver knows |
| `Models.tsx`            | `/console/models`, `/console/models/:id`          | models, their routes to providers and the routing policy                  |
| `Names.tsx`             | `/console/names`, `/console/names/:id`            | names, their chain of models, who sees them, cache                        |
| `Rules.tsx`             | `/console/rules`                                  | rules in their order, on and off; `TryRules.tsx`                          |
| `RuleEditor.tsx`        | `/console/rules/new`, `/console/rules/:id`        | one rule, with its effect beside it                                       |
| `Guards.tsx`            | `/console/guards`, `/console/guards/:id`          | guards, their order and try                                               |
| `GuardEditor.tsx`       | `/console/guards/new`, `/console/guards/:id/edit` | one guard, with its effect beside it; `guard.ts` (the config)             |
| `TryPast.tsx`           | in the form of a guard and of a rule              | the draft tried on past calls; `pastCalls.ts` (what an answer proves)     |
| `AskModel.tsx`          | from the try of a model guard                     | the yes to a ceiling of cost, without which the model is not asked        |
| `TryCall.tsx`           | `/console/try-call`                               | what would happen to a whole call; `TriedCall.tsx` (the result)           |
| `wholeCall.ts`          |                                                   | what that try sends and what its answer proves                            |
| `PersonField.tsx`       |                                                   | a user, found by name or address                                          |
| `Health.tsx`            | `/console/health`                                 | every route's state and numbers, every 5 seconds; `health-words.ts`       |
| `ProviderTest.tsx`      | on a provider                                     | one small real call; `ProviderRoutes.tsx` shows the routes with health    |
| `choose.ts`             | on a name (`WouldHappen.tsx`)                     | the order of the candidates of a call, an estimate                        |
| `ruleWords.ts`          |                                                   | the words of the `RuleBuilder`                                            |
| `Prices.tsx`            | on a model                                        | prices of a route: now, coming and earlier                                |
| `common.tsx`            |                                                   | dialog with a form, refusals of a write, delete                           |
| `money.ts`, `policy.ts` |                                                   | prices as dollars; the words of the `PolicyEditor`                        |
| `*.test.tsx`            |                                                   | the tests                                                                 |

## Rules

- A role sees only what it may do: `huginn.catalog.read` opens the pages, `huginn.providers.write`, `huginn.models.write`, `huginn.names.write` (names and rules) and `huginn.guards.write` allow changes.
- A provider secret is sent once and kept nowhere. Any change of the provider's address needs it again.
- A write sends the version it was made from. A change by someone else is said, and the typed text stays.
- A rule or guard the console cannot read is shown as it is and never written.
- The text of a try goes into the request and nowhere else. The same holds for a draft that is tried on past calls.
- A try of a model guard asks the price first. A request with a ceiling leaves only by a press that names the
  amount, with a mark new for each yes; the same mark is sent again only with the same request after a lost answer.
- A try on past calls says "none" without a reserve only when every call of the range was tried. What was not tried stands beside the result.
- The try of a whole call needs `huginn.guards.write`, `huginn.catalog.read`, `huginn.ceilings.read` and `huginn.usage.read`. Its body stays in the memory of the page. "Would be allowed" and "would be refused" always stand with "if nothing changes until then", and `unknown` is shown as neither.
- What a server or another person wrote (a name, a title, a reason, a code) is text, never a link, a style or a key of a list.
- What is not measured is said as such, never as 0.
- Saving a policy writes only the routes that changed, and says which are saved when one fails.
- Only a price that does not hold yet can be taken back.
- Money is in whole credits (a millionth of a dollar), with no floating point.

## Depends on

[@iraven/odin-ui](../../../../../packages/ui/README.md), `../../api/hooks`, `../../auth`.

## Test

`npx vitest run apps/console/src/pages/models`
