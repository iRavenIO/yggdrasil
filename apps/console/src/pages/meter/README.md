# Meter pages

What model calls cost and how much may be spent. Both pages talk to Huginn.

| File                | Address                                          | What it does                                                                |
| ------------------- | ------------------------------------------------ | --------------------------------------------------------------------------- |
| `Usage.tsx`         | `/console/usage`                                 | sums and single calls over a range of days, with filters, a chart and a CSV |
| `UsageFilters.tsx`  |                                                  | the chips above the numbers: days, who, what, and by what they are summed   |
| `Ceilings.tsx`      | `/console/ceilings`                              | spending ceilings and how much of each is used; rate limits on a second tab |
| `CeilingEditor.tsx` | `/console/ceilings/new`, `/console/ceilings/:id` | one ceiling, with what is used of it beside the form                        |
| `CeilingAbout.tsx`  |                                                  | how one ceiling stands, at what pace, and who filled it                     |
| `RaiseEditor.tsx`   |                                                  | raising a ceiling for a time                                                |
| `pace.ts`           |                                                  | full, near or neither; a raise that holds; the pace                         |
| `ceiling.test.tsx`  |                                                  | the tests of the list, one ceiling and the pace                             |
| `subjects.ts`       |                                                  | whom a ceiling or rate limit is for, in words                               |
| `amounts.ts`        |                                                  | credits as dollars; numbers too large to show exactly                       |
| `days.ts`           |                                                  | days as `yyyy-MM-dd` in a time zone                                         |
| `course.ts`         |                                                  | the cost over time, one place for each day or hour                          |
| `csv.ts`            |                                                  | the CSV text and its download                                               |
| `meter.test.tsx`    |                                                  | the tests of both pages                                                     |

## Usage

The address holds the question, so it can be copied:

```
/console/usage?from=2026-05-01&to=2026-05-31&group_by=day,model&provider=prv_1
```

A range ends today at the latest and has 400 days at most. Without `from` and `to` it shows the last 30 days. `group_by` takes up to three of `day`, `hour`, `user`, `group`, `key`, `name`, `model`, `provider`, `door` and `status`, or `none`. The default is `day`. `tab=calls` shows single calls. The filters are `user`, `group`, `key`, `name`, `model` and `provider`.

The chart has a place for every day or hour that was asked for, with 0 where nothing was spent, and none for what has not come yet. The hour that comes twice when the clock goes back is one place that says so. Hours of more than 31 days are added up by day.

## Ceilings

A ceiling is a limit in credits per day, week or month, for the installation, a group, a user, a key, or each user or key by default. `?tab=limits` shows the rate limits: requests and tokens per minute and calls at once.

## Permissions

`huginn.usage.read` opens usage, `huginn.ceilings.read` opens ceilings, `huginn.ceilings.write` allows changes.

## Rules

- A credit is one millionth of a dollar. A number above what JavaScript holds exactly is never shown rounded: the page says it is too large.
- A CSV cell that a spreadsheet would run as a formula gets a `'` in front.
- A write sends the version it was made from, and a conflict overwrites nothing.
- An empty rate limit means no limit.
- When the sums are behind, the page says by how much.

## Depends on

[@iraven/odin-ui](../../../../../packages/ui/README.md), `../../api/hooks`, `../models` (the form dialog, delete and refusals).

## Test

`npx vitest run apps/console/src/pages/meter`

## Not finished

A call has no link to its trace, because a usage row holds no trace id.
