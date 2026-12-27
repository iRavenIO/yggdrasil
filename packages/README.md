# Packages

Code that the applications share. Each folder is an npm workspace.

- [ui](ui/README.md): `@iraven/odin-ui`, the components, design tokens and two build plugins.

A package does not depend on an application. [apps/console](../apps/console/README.md) depends on `@iraven/odin-ui`.

Test from the repository root with `npx vitest run packages`.
