# Periodic tools are opt-in, advisory, and throttled only on scheduled runs

`outdated` used to run by default once a day (`npm.checkOutdatedEvery`). We made it, check-engine and check-target **periodic tools**: off unless named in `periodic.tools`, run at most once per `periodic.every` days (default 14) on full runs only, never in `staged`, and advisory (they never fail a run). Naming one on the command line (`qoq outdated`, `qoq check-engine --json`) runs it whatever `periodic.tools` says and leaves its lock untouched, so the skill's `bump` keeps on-demand data through `npx qoq outdated --json` without a separate subcommand. A dependency, engine or target report is a sprint-level chore, not a per-commit signal.

`@ladamczyk/outdated` stays a non-optional peer so `qoq outdated` always works; check-engine and check-target are optional peers, and enabling one that isn't installed fails the run with an install hint (exit 2), whether or not it is due.

**Consequences**: breaking change (8.0.0): `npm.checkOutdatedEvery`, the `npm` tool name and `--skip-npm` are gone. Locks stay in `node_modules/@ladamczyk/qoq-cli/bin/`, so a reinstall, a fresh CI checkout or (in this repo) a build restarts the period: accepted.
