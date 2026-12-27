# Applications

The programs of this repository that a person opens. Each folder is an npm workspace.

- [console](console/README.md): the web console of Odin, `@odin/console`.

An application may depend on [packages](../packages/README.md). No package depends on an application.

Build all of them with `npm run build` and test with `npx vitest run apps`, both from the repository root.
