# Installer

What the console shows, at any address, while the installation is not installed. `Root.tsx` picks it when the state is `fresh` or `setup`.

- `Installer.tsx`: for `fresh` the first owner; for `setup` the steps, for the owner only.
- `FirstOwner.tsx`: setup code, email, name and password.
- `Frame.tsx`: the steps at the side, "Step 3 of 10" on a phone, and the question of a step.
- `Setup.tsx`: the present step and the way to the others.
- `steps.ts`: the steps in order: `base_address`, `key_service`, `object_store`, `trace_store`, `capture`, `mail`, `brand`, `first_provider`, `done`.
- `SimpleSteps.tsx`: address, key service, what is kept, brand, done.
- `ResourceStep.tsx`: object store, trace store and mail, with a test of the connection.
- `common.tsx`: one request at a time, how its failure and a passed test read, and the one row of buttons.
- `installer.test.tsx`: the tests.

## Try it

There is no separate address. Point the console at an installation that is not finished, or run the tests.

```sh
npx vitest run apps/console/src/pages/installer
```

## Rules

- One question on a page. One solid button: that of the step, or "Go on" when the step has nothing left to do.
- The time of a test is measured by the browser; the server gives none.
- The setup code and the password stay in their inputs until sent: no state, storage, address, cache or log holds them.
- Nobody is sent to sign-in without asking for it.
- A saved secret reads as "set" and is not sent unless typed again. Another address asks for it again.
- A locked setting cannot be changed and is left out of what is sent.
- `mail` and `first_provider` can be skipped.

## Depends on

Heimdall (`/heimdall/v1/install/first-owner`), Odin (`/odin/v1/install`, `/odin/v1/settings`, `/odin/v1/resources`), `../../auth` and [@iraven/odin-ui](../../../../../packages/ui/README.md).

## Not finished

The browser test of the whole installer (`apps/console/e2e`) has not been run.
