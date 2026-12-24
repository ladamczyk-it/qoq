# CLAUDE.md

Consumer-facing context (config values) lives in `README.md`.

## Commands

```bash
npm test # from the repo root — no per-package test script
```

## Internal architecture

Config-only package: `src/config.js` (the `./config` export) extends the base Prettier config with `prettier-plugin-sort-json`; `index.json` spells out the same result in full, so keep them in step. No build step required.
