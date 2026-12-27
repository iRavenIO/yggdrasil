# Pages

One folder per group of pages. `router.tsx` lists every page and loads it when it is opened.

- `access/`: members, keys, sign-in.
- `data/`: the space of one user, shared spaces and their files.
- `installer/`: the installer.
- `meter/`: usage and ceilings.
- `home/`: the overview.
- `models/`: providers, models, names, rules, guards, health.
- `platform/`: settings, resources, events, webhooks, documents, mail, brand, portal and the list of alerts.
- `playground/`: messages, and up to three answers side by side.
- `quality/`: scores, review, prompts, datasets, judges and experiments.
- `shared-trace/`: the page of a share link, without a session.
- `start/`: the first call in three steps.
- `trace/`: the page of one trace.
- `traces/`: the lists of traces and sessions, and the live page.
- `NotBuilt.tsx`: what a page that is not built yet shows.

A page handles loading, empty, error and no permission, and takes its words from `locales/`. Test one folder with `npx vitest run apps/console/src/pages/trace`.
