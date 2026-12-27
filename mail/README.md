# Mail templates

The mails the console sends to members: an invitation, an alert and the test of the mail settings, in `en`, `nl` and `de`.

## Files

- `<language>/<mail>.txt` (first line `Subject: ...`) and `<language>/<mail>.html`, the same content.
- `words.json`: sentences for values (alert key, severity, what the alert is about, role), per language and mail. Sent along as `words`; Odin's mail service puts the sentence in place of the value. A value without one, such as the key of a saga rule, stays as it is.
- `sample.json`: values for tests and the console's preview.
- `colors.json`: the colours, made from `packages/ui/src/tokens.css` by `node scripts/gen-mail-colors.mjs`. Do not edit it: run that after a change of the tokens. A template names a colour, `[[light.card]]` or `[[dark.card]]`, and the build puts the value there.

## Variables

| Mail            | Must be in HTML and text | May also use |
| --------------- | ------------------------ | ------------ |
| `invite_member` | `link`, `role`           |              |
| `alert`         | `alert_key`, `link`      | `severity`, `started_at`, `about`, `amount`, `limit` (`-` when the alert has none) |
| `test`          |                          |              |

Every mail may use `brand_name`, `brand_logo_url`, `brand_logo_dark_url` (shown on dark), `brand_color`, `brand_accent`, `brand_on_accent` and `base_url`.

In the alert the severity is a badge and an empty row (`-`) is hidden. A template has no condition, so the value itself is a class there and the style block has a rule for it; a mail program that drops the style block shows a grey badge and the row. The rules carry the first word of each severity in `words.json`: change both together. `about` has words for a ceiling of the installation, a group, a user or a key; with the id of a group or a key in it, it still reads as Odin sent it.

## The customer's colour

The main button is filled, and the word on it must be readable, which `brand_color` alone does not tell. So the sender must pass two values, both as `#rrggbb`:

| Variable | Value |
| --- | --- |
| `brand_accent` | the ground of the button: `--color-primary` of `brandTokens(odin.brand.color).light` in `packages/ui/src/theme.ts` |
| `brand_on_accent` | the word on it: `--color-primary-text` of the same |

The rule there: the word is `primary-text` or white, whichever has more contrast. If neither has 4.5 to 1, the lightness of the colour moves in steps of 0.01 (OKLab), darker or lighter, to the nearest that has. For the default colour, or a value that is not `#rrggbb`, both stay empty: the button then has Odin's own colours, in light and in dark. Never pass one without the other.

**Odin's mail service does not pass them yet**, so every main button now has Odin's colour. Nothing else in a mail takes the customer's colour.

## Build

`npm run build` runs `node scripts/build-mail.mjs`, which writes `dist-mail/`; `serve -mail` answers `/_mail/` from it. The script is the source for both front ends: draupnir (the portal) runs its own copy.

## Test

```sh
npx vitest run scripts/mail.test.mjs
```

## Not finished

Not sent through a mail server and not tried in mail programs.
