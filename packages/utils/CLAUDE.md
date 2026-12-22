# CLAUDE.md

Consumer-facing context (exported functions and their signatures) lives in `README.md`.

## Commands

```bash
npm run build # Rolldown → ./lib, outputs CJS + ESM
npm test      # from the repo root — no per-package test script
```

## Internal architecture

Three modules exported from `src/index.ts`:

- **`executeCommand`** — wraps `child_process.spawn` in a Promise; overloaded to return `EExitCode` or captured stdout string depending on `captureOutput`
- **`packages`** — thin wrappers around `local-pkg` (`isPackageExists`, `getPackageInfoSync`, `loadPackageJSONSync`)
- **`paths`** — three helpers that compose `process.cwd()` with `path.resolve` to produce absolute or relative paths
