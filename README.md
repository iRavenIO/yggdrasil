# Yggdrasil

The web console of Odin, for the people who run an installation. In it they manage members and keys, set up model providers, models and names, set spending ceilings, read usage, and read traces.

Odin is a platform for one tenant that gives an application sign-in, a model gateway, traces, and each user's own encrypted data. Yggdrasil is the part with screens. It keeps no data of its own: it calls the HTTP APIs of the other products on the same origin, and it is served under `/console/`. What Odin does and how to install it is on [odin.iraven.io](https://odin.iraven.io).

## Status

In use. Every page of the navigation is built. The interface is in English, Dutch, German and French. What a part still lacks is under "Not finished" in the README of its folder.

## What you need

- Node 22.22.2 or later (`.nvmrc`) and npm.
- To use the console against real data: a running installation of the other products. This repository does not start one; [odin](https://github.com/iRavenIO/odin) holds a development stack.

## Install, run, test

```sh
npm ci
npm test            # every unit test, in jsdom
npm run check       # types, lint, tokens, API types, styles, licences, names, languages
npm run build       # the console into apps/console/dist
npm run storybook   # the components, on port 6006
npm run dev --workspace @odin/console
```

`npm run dev` starts Vite. `apps/console/vite.config.ts` sets no proxy to the products, so the dev server alone cannot reach them and the console shows an error.

`npm run e2e:origin` needs `npm run build`, Go and Chromium, and no installation: it runs the built console on [serve](serve/README.md) and fails on a request to another origin. It covers the pages before sign-in.

`npm run e2e` runs the browser test. against a fresh installation, which `ODIN_BASE_URL` names; without it nothing is tested, and the command says so. See [apps/console/e2e](apps/console/e2e/README.md).

## Map

- [api](api/README.md): pinned copies of each product's `openapi.yaml`.
- [apps](apps/README.md): the applications. There is one, the console.
- [apps/console/src](apps/console/src/README.md): the source of the console.
- [design/iraven](design/iraven/README.md): the iRaven design, its values, marks and pictures.
- [mail](mail/README.md): the mails to members.
- [packages](packages/README.md): code the applications share. There is one package.
- [packages/ui](packages/ui/README.md): the components and design tokens, `@iraven/odin-ui`.
- [scripts](scripts/README.md): the checks and the type generator.
- [serve](serve/README.md): the program of the container.

Root files: `package.json` (workspaces and scripts), `tsconfig.base.json` and `tsconfig.json` (TypeScript), `eslint.config.js`, `prettier.config.js`, `vitest.config.ts`.

## Container

`Dockerfile` builds the image: the built console and `serve`, with no shell, not root, for a read-only file system. The image also holds the mails of [mail](mail/README.md), which `serve` answers from `/_mail/`.

## Licences

`npm run check:licences` allows one list of licences for what is shipped. A tool of the build or the tests with another licence is named in `scripts/licence-tools.json`; the check builds the console and fails if a file of such a tool is in it.

## Read next

Start with [apps/console/src](apps/console/src/README.md), then [packages/ui](packages/ui/README.md).

## Licence

Apache License 2.0. See [LICENSE](LICENSE).

The iRaven raven mark was drawn for iRaven. © iRaven. It is not covered by the Apache licence of the code.
