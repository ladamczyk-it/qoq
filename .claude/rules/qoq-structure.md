# Project structure

New files follow these patterns.

## Tests

- Name: `*.test.{js,jsx,ts,tsx}`.
- Package code: beside the source in `packages/*/src/`.
- Repo and skill scripts: `tests/site/` and `tests/skills/`, never inside `skills/`. A shipped skill must not carry `vitest` imports or test files that a host project's default Vitest `include` would pick up when the skill is copied into `.claude/skills/`.
- Docs site, Playwright: `website/e2e/`.
- Plugin hooks: beside the source in `hooks/`.

## Names and imports

- Folders and scripts: `kebab-case`.
- A module that exports a class: `PascalCase.ts`. Other modules: `camelCase.ts`.
- Relative imports: match the package. `packages/cli` and `packages/oxlint-*` end in `.ts`; `utils`, `knip`, `eslint-v9-*` and `stylelint-*` use no extension.

## Packages

A package in `packages/` is a `kebab-case` folder with `src/`, `CLAUDE.md`, `LICENSE`, `README.md` and `package.json`.

## Structurelint

Before creating a file or folder, read the `structurelint` block in `qoq.config.*`, or a standalone structurelint config if there is one, and follow it.
