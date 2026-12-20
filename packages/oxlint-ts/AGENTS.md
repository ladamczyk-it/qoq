# @ladamczyk/qoq-oxlint-ts — Agent Context

Oxlint layer template for QoQ projects (equivalent to `@ladamczyk/qoq-eslint-v9-ts`).

Analyzed against [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0). See `README.md` and `parity.json` for exact mapped and omitted rules.

## Naming conventions (not enforced by Oxlint)

`@typescript-eslint/naming-convention` requires TypeScript type information (`getParserServices`) and has no native Oxlint rule. Follow these conventions in TS code:

- Interfaces: `I` + `PascalCase`
- Type aliases: `T` + `PascalCase`
- Enums: `E` + `PascalCase`, members in `UPPER_CASE`
- Classes: `PascalCase`
- Functions, methods, class properties: `camelCase` (`static` class properties: `UPPER_CASE`)
- Parameters: `camelCase` (leading `_` allowed)
- Variables: `camelCase`, `PascalCase`, or `UPPER_CASE`
