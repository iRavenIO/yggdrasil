# Platform pages

Settings, resources, events, webhooks, documents, mail, brand, portal and the list of alerts.

## Files

| File                                      | What it holds                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `SettingField.tsx`                        | one setting, drawn from the server's description of it; all its writes                      |
| `values.ts`                               | what a typed value may be                                                                   |
| `Settings.tsx`, `Brand.tsx`, `Portal.tsx` | the pages made of settings                                                                  |
| `Resources.tsx`, `Mail.tsx`               | resources and their test; the forms are the installer's `ResourceStep`                      |
| `mail-preview.ts`                         | the texts of a template with sample values, and nothing else of it                          |
| `Alerts.tsx`                              | open and past alerts; acknowledge. Words: `shell/alert-words.ts`                            |
| `Documents.tsx`                           | the documents that the deployment names: write, empty, download. Never shows what is in one |
| `Events.tsx`, `Webhooks.tsx`              | the record of events; endpoints and deliveries                                              |

## Run and test

From the root: `npm run dev --workspace @odin/console`, and `npx vitest run pages/platform`.

## Depends on

The API of Odin (`api/odin.yaml`), `@iraven/odin-ui`, the templates in `mail/`.

## Rules

- A setting or type this console does not know is still shown; an unknown type cannot be changed.
- Every write of a setting and of a webhook names the version it was made from. A conflict keeps what was typed.
- A secret is never put in the state of the page, the cache of queries, the address or a log.
- The mail preview runs nothing and loads nothing. It shows no styles: the console's content policy takes none inline.

## Not finished

Only the settings of Odin have words; others show their names. Saving a resource has no version, as the API takes none.
