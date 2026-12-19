# CLAUDE.md

Consumer-facing context (config values) lives in `AGENTS.md`.

## Commands

```bash
npm test # from the repo root — no per-package test script
```

## Internal architecture

Config-only package: `src/config.cjs` holds the oxfmt preset, `src/config.d.cts` types it. CommonJS so
that `import` and `require` both give the plain object. No build step required.

oxfmt silently ignores unknown options, so a passing check proves nothing about the config: assert new
options through formatted output.
