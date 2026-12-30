# Invocations and call graph

Lookup tables for [SKILL.md](../SKILL.md). Each command's reference owns its rules.

## Invocations

| Invocation                                     | Scope                                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| `/qoq init`                                    | the whole project                                      |
| `/qoq fix`                                     | `qoq.config`'s `srcPath`                               |
| `/qoq fix src/auth/token.ts`                   | those files only                                       |
| `/qoq refactor`                                | `qoq.config`'s `srcPath`                               |
| `/qoq refactor src/modules/npm`                | those paths only                                       |
| `/qoq refactor --decisions auto <paths>`       | unattended: apply the mechanical tier, advise the rest |
| `/qoq bump`                                    | every outdated dependency                              |
| `/qoq bump --scan`                             | also vulnerable ones, via `qoq scan` — experimental    |
| `/qoq plan <requirements file or description>` | —                                                      |
| `/qoq plan <requirements> --tool jira`         | also raise the tickets there — experimental            |
| `/qoq plan <requirements> --diagrams`          | also chart the plan before approval — experimental     |
| `/qoq triage`                                  | this repository's open issues                          |
| `/qoq triage skip 115, 120`                    | the same, those left unread — plain words, no flags    |
| `/qoq replan .qoq/plans/<plan>/`               | that plan only — refuses on uncommitted changes        |
| `/qoq execute [.qoq/plans/<plan>/]`            | omitted → ask, unless exactly one plan is approved     |
| `/qoq execute <plan> --base develop`           | start branch for its stacked PRs — else it asks        |
| `/qoq execute --source jira`                   | import a milestone from there, run it — experimental   |
| `/qoq execute <plan> --session-limit 60`       | stop before spending past 60% of the 5-hour limit      |
| `/qoq execute <plan> --session-limit-agy 80`   | cap one engine only: `-agy`, or `-cc` for Claude       |
| `/qoq execute <plan> --weekly-limit 80`        | same for the 7-day limit; no flag, no limit            |
| `/qoq execute <plan> --docs`                   | also document each milestone — experimental, opt-in    |
| `/qoq test <what to cover>`                    | —                                                      |
| `/qoq compress`                                | every `CLAUDE.md` and `AGENTS.md` git tracks           |
| `/qoq compress docs/ skills/qoq/references`    | those paths only                                       |
| `/qoq document`                                | files changed since the merge-base with the default    |
| `/qoq document src/auth`                       | those paths only                                       |
| `/qoq mermaid <description>`                   | print the chart                                        |
| `/qoq mermaid <description> --to docs/a.md`    | write it there — created, or appended                  |
| `/qoq mermaid <description> --to docs/a.md#x`  | at the end of the section whose anchor is `x`          |
| `/qoq sheriff`                                 | files changed since the merge-base, as they stand      |
| `/qoq sheriff src/auth 'src/**/*.ts'`          | a snapshot of those paths — intent not judged          |
| `/qoq sheriff main..HEAD`                      | that range's diff, no plan — intent not judged         |
| `/qoq sheriff <PR link>`                       | any repo's PR, security → proposed comments            |
| `/qoq review <PR link>`                        | any repo's PR vs its description → proposed comments   |
| `/qoq sheriff\|review <scope> --agy`           | on Antigravity, Claude the fallback — experimental     |
| `/qoq plan\|replan <…> --agy`                  | agy explores and designs — exp.                        |
| `/qoq feedback`                                | asks which command or agent it's about                 |
| `/qoq feedback qoq-developer`                  | about that agent — any command, agent, or `qoq`        |
| `/qoq doctor`                                  | the whole project                                      |

## Who calls whom

| Command    | Calls                                                                                                | Called by                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `fix`      | `scripts/check.mjs`, no agent                                                                        | `refactor`, `bump`, `execute`, `test`, `compress`                   |
| `refactor` | its own `qoq-refactorer` (which runs `fix`) and `qoq-designer`                                       | `bump`, `execute`, `test`                                           |
| `bump`     | `fix`, `refactor` — both per patch                                                                   | —                                                                   |
| `plan`     | `grilling` + `domain-modeling` (external), `mermaid`                                                 | —                                                                   |
| `triage`   | `plan` for the batch                                                                                 | —                                                                   |
| `replan`   | `grilling` + `domain-modeling` (external), `mermaid`                                                 | —                                                                   |
| `execute`  | `tdd` (external), `fix`, `refactor`, `sheriff`, `review`, `document`, `mermaid`; its own `qoq-retro` | `plan` — offered at approval, never dispatched from inside it       |
| `test`     | `tdd` (external), `fix`, `refactor`                                                                  | —                                                                   |
| `compress` | `writing-for-agents` (external), `fix`                                                               | —                                                                   |
| `document` | its own `qoq-scribe`; offers `mermaid`                                                               | `execute` — per milestone, after the gate                           |
| `mermaid`  | its own `qoq-artist`                                                                                 | `plan`, `replan`, `execute` — when `--diagrams` is on               |
| `sheriff`  | its own `qoq-sheriff`; `fix` to re-gate                                                              | `execute` — every milestone, always                                 |
| `review`   | `code-review` (external), its own `qoq-reviewer` ×2 axes; `fix`; `sheriff`                           | `execute` — every milestone and once per plan, always               |
| `feedback` | —                                                                                                    | every top-level command, at the end, when `learn.mjs --due` says so |
| `init`     | its own `qoq-migrator`; `doctor` as its last step                                                    | `doctor` — offered when there is no config                          |
| `doctor`   | `scripts/doctor.mjs`, no agent                                                                       | —                                                                   |
