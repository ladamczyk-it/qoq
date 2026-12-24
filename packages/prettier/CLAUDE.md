# CLAUDE.md

Consumer-facing context (config values) lives in `README.md`.

## Commands

```bash
npm test # from the repo root — no per-package test script
```

## Internal architecture

Config-only package: `index.json` holds the Prettier preset, and `src/config.js` (the `./config` export) repeats the same values for programmatic use, so change both. No build step required.
