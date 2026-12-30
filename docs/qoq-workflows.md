# QoQ workflows — diagrams

**Human reference, not the spec.** Every rule these diagrams show is written out
in prose in `SKILL.md` and the command references, and the prose is what an agent
reads and what wins where the two ever disagree. These are here so a person can
see the shape of a command at a glance without reading it end to end — nothing
routes off them.

**They stay in sync in both directions, in the same change.** Editing a diagram
without editing the prose it maps to below is how this file turns into a
confident lie about a workflow that no longer exists — and prose edited without
the diagram is the same lie pointed the other way. The prose still wins on a
disagreement, so a change that starts here isn't finished until it's argued out
in the reference file too.

Why any of it is shaped this way is a third file, [qoq-design.md](qoq-design.md)
— also outside the skill, and for the same reason these diagrams are.

| Diagram                                           | Prose it reflects                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Entry](#entry)                                   | [skill](../skills/qoq/SKILL.md)                                                                                                                  |
| [`init`](#init)                                   | [init.md](../skills/qoq/references/init.md), [qoq-migrator](../skills/qoq/agents/qoq-migrator.md)                                                |
| [`fix`](#fix)                                     | [fix.md](../skills/qoq/references/fix.md), [cli.yaml](../skills/qoq/references/cli.yaml)                                                         |
| [`refactor`](#refactor)                           | [refactor.md](../skills/qoq/references/refactor.md)                                                                                              |
| [`bump`](#bump)                                   | [bump.md](../skills/qoq/references/bump.md)                                                                                                      |
| [`plan`](#plan)                                   | [plan.md](../skills/qoq/references/plan.md)                                                                                                      |
| [`triage`](#triage)                               | [triage.md](../skills/qoq/references/triage.md)                                                                                                  |
| [`replan`](#replan)                               | [replan.md](../skills/qoq/references/replan.md)                                                                                                  |
| [`execute`](#execute)                             | [execute.md](../skills/qoq/references/execute.md), [retro.md](../skills/qoq/references/retro.md), [qoq-retro](../skills/qoq/agents/qoq-retro.md) |
| [`test`](#test)                                   | [test.md](../skills/qoq/references/test.md)                                                                                                      |
| [`compress`](#compress)                           | [compress.md](../skills/qoq/references/compress.md)                                                                                              |
| [`document`](#document)                           | [document.md](../skills/qoq/references/document.md), [qoq-scribe](../skills/qoq/agents/qoq-scribe.md)                                            |
| [`mermaid`](#mermaid)                             | [mermaid.md](../skills/qoq/references/mermaid.md), [qoq-artist](../skills/qoq/agents/qoq-artist.md)                                              |
| [`sheriff`](#sheriff)                             | [sheriff.md](../skills/qoq/references/sheriff.md), [qoq-sheriff](../skills/qoq/agents/qoq-sheriff.md)                                            |
| [`review`](#review)                               | [review.md](../skills/qoq/references/review.md), [qoq-reviewer](../skills/qoq/agents/qoq-reviewer.md)                                            |
| [`agy` roles](#agy-roles)                         | [agy.md](../skills/qoq/references/agy.md), [agy-validate.mjs](../skills/qoq/scripts/agy-validate.mjs)                                            |
| [`feedback`](#feedback)                           | [feedback.md](../skills/qoq/references/feedback.md)                                                                                              |
| [`doctor`](#doctor)                               | [doctor.md](../skills/qoq/references/doctor.md), [doctor.mjs](../skills/qoq/scripts/doctor.mjs)                                                  |
| [A plan under a feature](#a-plan-under-a-feature) | [plan-template.md](../skills/qoq/assets/plan-template.md), [feature-status.mjs](../skills/qoq/scripts/feature-status.mjs)                        |

**Legend, shared by all eighteen.** Purple = a subagent and everything it does.
Amber dashed = a command run directly. Cyan = the user. Red = a qoq command
invoked from inside another.

**One syntax trap worth knowing before you edit a node:** a label must not _start_
with a backtick. `X["` + backtick puts Mermaid into markdown-string mode, and
anything following the closing backtick is a lexer error — the whole diagram then
renders as nothing at all, with no hint as to which node did it. Backticks
anywhere else in a label are fine, so lead with a word: `X["run \`test:one\` on …"]`.

---

## Entry

```mermaid
flowchart TD
    Q["/qoq [command]"] --> ENTRY

    ENTRY["**scripts/entry.mjs --project --command $0**<br/>injected into SKILL.md at invocation<br/>(`!` dynamic context) — the thread reads its<br/>output, never runs it for the top-level run.<br/>Composes the head-of-run checks and<br/>prints a section each, with what to do<br/>*the sequencing rules live here rather than<br/>in SKILL.md, which every run of every<br/>command loads whether it needs them or not*"]

    ENTRY --> CMD{"$0 a known<br/>command?"}
    CMD -->|"no — empty or unknown"| CASK(["**one `command` section, exit 0**<br/>take the command the request plainly<br/>maps to, ASK only when several or none fit,<br/>then run the entry.mjs line it prints<br/>*a non-zero exit would abort the skill;<br/>nothing else runs, stats least of all*"])
    CMD -->|yes| FROOT{"feature.json at<br/>--project?"}
    FROOT -->|"yes — a feature's parent<br/>folder, not a repo"| FSTOP(["**one `project` section, exit 0**<br/>STOP — nothing runs, nothing is written;<br/>tell the chief of staff (or the user)<br/>to relaunch from inside the repo<br/>*a session launched before its `cd`<br/>would read<br/>the wrong CLAUDE.md and qoq.config*"])
    FROOT -->|no| MODELS

    subgraph HEAD["what entry.mjs runs, in order"]
        direction TB
        MODELS["**1. model-tiers.mjs** —<br/>reads ANTHROPIC_DEFAULT_*_MODEL from<br/>the settings `env` blocks, local over<br/>project over user<br/>*prints one WARN per tier mapped to a<br/>dearer family, and nothing otherwise —<br/>no mapping is the normal case*"]
        MODELS --> ENG
        ENG["**2. agy-engines.mjs** — the roles this<br/>command runs whose future.unstable_skill_agy_*<br/>key is true in qoq config --json<br/>(future-flags.mjs), or all of them<br/>with --agy *(the thread re-runs entry with<br/>--agy --engines-only: no user text in the shell)*<br/>probe once: a read-only agy allowlist and<br/>`agy --version` · `agy acp --help`, else<br/>transport ipc · key 'ipc' → the bridge · *silent with every key off*"]
        ENG --> UNST
        UNST["**future-flags.mjs** — every<br/>future.unstable_skill_* key that is on →<br/>an `unstable` section naming the features<br/>*silent with every key off*"]
        UNST --> DOC
        DOC["**doctor.mjs needsDoctor** —<br/>old-layout files, copied agents,<br/>a missing rule or an old rule hash → a one-line `doctor`<br/>section. *a hint only, skipped for doctor and init*"]
        DOC --> STATSN
        STATSN["**3. stats.mjs &lt;command&gt;** —<br/>reads qoq.config `stats:`, then<br/>~/.claude/qoq/consent.md<br/>*on exit 1 it prints the disclosure itself,<br/>quoting the literal request body — so it<br/>cannot drift from what is sent, and every<br/>run that isn't asking stops paying for it*"]
    end

    HEAD --> SECT["**stdout: one section per check**"]

    SECT -.->|"an engines section is present"| EAGY(["**references/agy.md** — hold the map<br/>for the run · a failed probe is one<br/>printed line, never a question"])

    SECT -.->|"an unstable section, or<br/>an experimental flag typed"| UREP(["**references/unstable.md** — note every<br/>problem in the feature, recovered ones too;<br/>at the end **learn.mjs --kind unstable**,<br/>one record per distinct problem<br/>*same `learning` consent*"])

    SECT -.->|"a models section is present"| MWARN(["**show the WARN lines to the user**<br/>*a cheaper tier sent to a dearer model<br/>is spend nobody chose on this run*"])

    SECT -.->|"stats never asked"| SASK(["**ASK THE USER**<br/>send anonymous usage stats?<br/>*consent is never defaulted*"])
    SASK -.->|"record it: `stats.mjs &lt;command&gt;<br/>--consent yes/no`"| SECT

    INNER(["**an inner command starts**<br/>(a `fix` inside `execute`, per ticket)"]) -.->|"runs `stats.mjs &lt;inner&gt;` once —<br/>send only, exit 1 ignored, never asks"| STATSN

    SECT --> OPT

    OPT{"which<br/>command?"}
    OPT -->|"none given"| OASK(["**infer it from the request** —<br/>ASK when several or none fit"])
    OASK -.-> OPT

    OPT -->|init| RINIT["**qoq init**<br/>config, migration, doctor"]
    OPT -->|fix| RFIX["**qoq fix**<br/>the check/fix loop"]
    OPT -->|refactor| RREF["**qoq refactor**<br/>green base, four assessments"]
    OPT -->|bump| RBUMP["**qoq bump**<br/>analyse, choose, apply"]
    OPT -->|plan| RPLAN["**qoq plan**<br/>requirements → approved plan directory"]
    OPT -->|execute| REXEC["**qoq execute**<br/>approved plan directory → delivered"]
    OPT -->|test| RTEST["**qoq test**<br/>coverage for code that exists"]
    OPT -->|compress| RCOMP["**qoq compress**"]



    classDef command fill:#f59e0b1a,stroke:#f59e0b,stroke-width:2px,stroke-dasharray:4 3
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class RFIX,RREF,RBUMP,RPLAN,REXEC,RTEST,RCOMP command
    class ASK,OASK,SASK,MWARN user
```

---

## `fix`

```mermaid
flowchart TD
    CHK["run the **check** form, one Bash call<br/>`node &lt;skill&gt;/scripts/check.mjs<br/>&lt;report dir&gt; [--skip-knip] [&lt;scope&gt;]`<br/>*no agent: copying commands needs no model*<br/>*`npx qoq --check` / `npm run qoq:check`<br/>by hand: the skill's hook refuses it*"]

    subgraph CHECKER["check.mjs *(everything the script does)*"]
        direction TB
        C00{"package.json has<br/>a qoq:check script?"}
        C00 -->|no| NOV
        C00 -->|yes| CDEL{"--skip-knip and<br/>no file left on disk?"}
        CDEL -->|yes| NONE(["**exit 0** — nothing to check,<br/>said in one line<br/>*also a ticket run where<br/>every tool skipped*"])
        CDEL -->|no| C0{"reports current, **and** the marker<br/>says the same mode + script<br/>(ticket: + these files) wrote them?"}
        C0 -->|"no"| RUN["empty the report files<br/>*a tool the script skips leaves no<br/>stale report behind*<br/>build first if the CLI is a symlink<br/>then `npm run qoq:check -- --json`<br/>*the project's flags hold*<br/>**with --skip-knip:** `npx qoq staged<br/>--json --skip-knip<br/>&lt;its flags&gt; &lt;files&gt;` instead<br/>*a ticket pays for its files only;<br/>qoq-cli below 6.4.1 → no verdict, upgrade*"]
        C0 -->|"yes"| DIG
        RUN -->|"exit 0 or 1"| DIG["the digest, first line quoting<br/>the script that ran<br/>*never the raw reports — a capped group<br/>or a line number comes from<br/>`summarize.mjs --only` / `--file`*"]
        RUN -->|"crash, failed build,<br/>unparsable report"| NOV(["**exit 2: no verdict**<br/>partial digest under a ⚠ header<br/>*never PASS — nor is any exit but<br/>0 or 3: 1 is node failing to start it*"])
    end

    CHK --> C00
    DIG --> SUM["digest"]
    SUM --> ANY{"findings?"}
    ANY -->|none| OUT(["**done**<br/>summarise every loop's fixes"])
    ANY -->|yes| FIX["fix the findings<br/>*auto-fixes: `npm run qoq:fix`*"]

    FIX --> VERT["verify **against the owning tool only**<br/>lint finding → re-run lint,<br/>not the whole suite"]
    VERT --> VT["then the **scoped** check —<br/>`test:one` on the touched files<br/>*(the ones that have tests)* + `build`"]
    VT -->|fails| VREV["revert that fix,<br/>carry it as unfixable"]
    VT -->|passes| PROG
    VREV --> PROG["**notify user**<br/>loop N: fixed X, N left"]
    PROG --> STUCK{"count went down?"}
    STUCK -->|no| OUT
    STUCK -->|yes| BUDGET{"3 loops<br/>since last ask?"}
    BUDGET -->|no| CHK
    BUDGET -->|yes| PERM(["**ASK THE USER**<br/>keep going?"])
    PERM -.->|"yes — counter resets"| CHK
    PERM -.->|no| OUT

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class PERM,PROG,NOV user
```

### Where the scoped gate runs

```mermaid
flowchart TD
    G0["a command dispatches a writer<br/>*(qoq-developer, qoq-tester)*"]
    G0 --> G1["the agent writes, then proves it<br/>runs with the **project's own**<br/>`test:one` / `test` / `build`"]
    G1 --> G1B["then **npx qoq staged &lt;its files&gt;**<br/>*the CLI's only path-scoped command:<br/>seconds, and it spares a whole<br/>dispatch-and-gate round on a lint nit*<br/>*writes no reports, so no digest — and<br/>never `--fix` or `--check`, neither<br/>of which takes a path*<br/>**qoq-developer adds `--skip-knip`**<br/>*(knip ignores the file list and reads<br/>the whole repo — mid-milestone that<br/>repo is missing the tickets to come)*"]
    G1B --> G2["hands back **the file list**"]
    G2 --> G3["**caller** dispatches<br/>**qoq fix** over that list<br/>*execute passes `--skip-knip` too;<br/>test does not — no next slice is coming*"]
    G3 -->|FAIL| G4{"budget<br/>spent?"}
    G4 -->|"no — resume it<br/>with the digest"| G1
    G4 -->|yes| G5(["**blocked** — bring the<br/>user the report"])
    G3 -->|PASS| G6(["gate passed —<br/>caller commits"])

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    class G5 user
    class G3 skill
```

---

## `refactor`

```mermaid
flowchart TD
    SCOPE["**scope** = positional paths,<br/>else `qoq.config`'s `srcPath`"]
    SCOPE --> LENSQ
    LENSQ{"**ponytail-review** in your own<br/>available-skills list?<br/>*read at the moment it is needed —<br/>already in context, never out of date.<br/>Cached at discovery time it went stale<br/>the moment somebody installed a lens,<br/>and it went stale silently*"}
    LENSQ -->|yes| GB
    LENSQ -->|missing| LENSASK(["**ASK THE USER** — before the<br/>green base, while a re-run is free.<br/>install &amp; re-run *(recommended)*,<br/>or proceed on 3 of 4 — assessment 4<br/>then runs with no counterweight"])
    LENSASK -.->|install| LENSSTOP(["**stop** — install, re-run.<br/>*nothing to clean up first*"])
    LENSASK -.->|proceed| GB
    GB["dispatch **qoq-refactorer** (Sonnet, unnamed)<br/>*(scope · interactive or auto · skill path · ponytail resolved?)* — it runs<br/>**qoq fix** for a green base. *this thread<br/>only asks, dispatches and resumes*"]
    GB --> GBQ{"green?"}
    GBQ -->|no| GBSTOP(["**stop** — nothing to refactor<br/>against a red base"])
    GBQ -->|yes| SEQ

    SEQ["**one at a time, in order** — each<br/>waits for the last to return, no<br/>background dispatch<br/>1. JSCPD — honest read<br/>2. this project's own conventions<br/>3. ponytail<br/>4. design — **qoq-designer**<br/>*--decisions auto runs all four too —<br/>it changes who decides, not what runs.<br/>each reported: findings · none · skipped*"]
    SEQ --> ASSESS["assessment *N* — 1–3 in the refactorer,<br/>4 on this thread"]
    ASSESS -.->|"3 only"| LENS["**ponytail-review**, preloaded into the<br/>refactorer (`skills:`), else its Skill tool.<br/>declined above = skipped, and named<br/>in the final summary"]
    LENS -.-> AQ
    ASSESS -.->|"4 only"| DSGN["dispatch **qoq-designer** (Sonnet)<br/>*(scope, project root)*"]

    subgraph DESIGNER["qoq-designer flow"]
        direction TB
        DSTACK["identify the **stack** from the<br/>scope's own files — .tsx/.jsx or an<br/>import from react — *not package.json*<br/>*(a server module in a React project<br/>is not a React scope)*"]
        DSTACK --> DIDX["read **assets/patterns/index.md**<br/>the smell→pattern routing table,<br/>plus **react/index.md** when the stack<br/>matched — additively, never instead<br/>*(never the per-pattern files —<br/>a catalogue read first is a<br/>pattern hunt, not a smell hunt)*"]
        DIDX --> DSMELL["hunt smells in the scope:<br/>name the cost each imposes **today**,<br/>check the cheaper native answer<br/>*(union, Record of fns, module —<br/>or pass children, for most React rows)*"]
        DSMELL --> DOUT["return: **the stack detected**, then<br/>per smell: where · cost · candidate<br/>pattern · **asset file** ·<br/>cheaper alternative · confidence<br/>+ smells found and **rejected**"]
    end

    DSGN --> DSTACK
    DOUT --> DREAD["**the refactorer, resumed** with the designer's<br/>return, opens only the asset files named for<br/>what it applies — the deep stack-idiomatic<br/>write-up, before/after, and when it's wrong"]
    DREAD -.-> AQ
    ASSESS --> AQ{"findings?"}
    AQ -->|none| NEXT
    AQ -->|yes| ACC["**through .claude/rules/ and<br/>code-conventions.md first** —<br/>ponytail's deletions included. a comment<br/>older than the run goes only if false or now<br/>carried by a name/type/test, quoted verbatim<br/>with why. *under --decisions auto it is<br/>never removed — an advisory*"]
    ACC --> APPR(["**ASK THE USER**<br/>apply these?<br/>*the refactorer returned status: question;<br/>auto: mechanical applied, rest advisories*"])
    APPR -.->|no| NEXT
    APPR -.->|yes| APPLY["**resume the refactorer** with the<br/>answer — it applies the fixes"]
    APPLY --> REGREEN["it runs **qoq fix**<br/>re-green before the next one"]
    REGREEN --> NEXT{"assessments left?"}
    NEXT -->|yes| ASSESS
    NEXT -->|no| RDONE(["**done** — what each<br/>assessment changed"])

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px

    class APPR,LENSASK user
    class REGREEN,LENS skill
    class DSGN,GB,APPLY agent
```

---

## `bump`

```mermaid
flowchart TD
    CLEAN{"worktree<br/>clean?"}
    CLEAN -->|no| BSTOP(["**stop** — commit or<br/>stash first"])
    CLEAN -->|yes| PLAN["**impact analysis** — what's outdated<br/>*(`npx qoq outdated --json`, read as<br/>`summarize.mjs --only outdated` lines:<br/>majorBump, latestInMajor, deprecated,<br/>stale, blocked, repository)*, minor/patch grouped,<br/>**one major step per package**<br/>*(nothing written, no patches yet)*"]
    PLAN --> SCANQ{"scan on?<br/>*--scan, or qoq.config<br/>future.unstable_skill_bump_with_scan*"}
    SCANQ -->|"no — the default"| SCANOFF["one plan line: **scan off**,<br/>how to turn it on.<br/>*no transitive fixes, no overrides,<br/>no re-scan — never shown as clean*"]
    SCANOFF --> MAJ
    SCANQ -->|yes| SCAN["**what's vulnerable** — `npx qoq scan --json`,<br/>read as `summarize.mjs --only scan` lines<br/>*(OSV: severity, fixVersion, dev, via)*<br/>vulnerable joins the plan even if not outdated,<br/>**fixVersion is the floor**<br/>*skipped / inconclusive → one line,<br/>never shown as clean*"]
    SCAN --> TRANS{"transitive?<br/>*(via has a parent)*"}
    TRANS -->|no| MAJ
    TRANS -->|yes| TPAR{"a release of **via.direct**<br/>pulls in ≥ fixVersion?<br/>*(latestInMajor, its range checked by npm view —<br/>provable only when direct is the parent;<br/>else unproven latestInMajor/latest)*"}
    TPAR -->|"yes, or unproven<br/>when they differ"| TBUMP["plan it as a bump<br/>of via.direct<br/>*latestInMajor, else latest;<br/>unproven still flagged at the re-scan →<br/>override next round*"]
    TPAR -->|no| TOVR{"fixVersion inside the<br/>parent's range?<br/>*(parent's package-lock.json entry)*"}
    TOVR -->|yes| TSUG["**suggest an override** —<br/>fixVersion,<br/>scoped to the parent<br/>*(global only when several<br/>parents, and named)*"]
    TOVR -->|no| TOUT["offer fixVersion<br/>**outside** the range<br/>as a separate choice — or<br/>*no fix available*"]
    TBUMP --> MAJ
    TSUG --> MAJ
    TOUT --> MAJ
    MAJ{"majors, or queued<br/>failures, among them?"}
    MAJ -->|yes| BUMPER["dispatch **qoq-bumper**<br/>(Sonnet, one per package,<br/>**all in one message**;<br/>a failed one → *analysis failed*)<br/>*(name, current version,<br/>repository URL)*"]
    MAJ -->|no| BAPPR

    subgraph BUMPFLOW["qoq-bumper flow *(everything the agent does)*"]
        direction TB
        MB0{"a newer major<br/>than current?"}
        MB0 -->|yes| MB1
        MB0 -->|"no — already on the<br/>latest major line"| MBL["target = **latest stable**<br/>within it"]
        MBL --> MB1
        MB1["read the changelog / release notes /<br/>migration docs for **current → target** —<br/>*repository first: shallow clone, then<br/>WebFetch of it, WebSearch last*"]
        MB1 --> MB2["grep **this codebase** for the<br/>APIs that actually changed"]
        MB2 --> MB3["return: breaking changes that<br/>land here, migration steps, risk<br/>— *no edits*"]
    end

    BUMPER --> MB0
    MB3 --> BAPPR(["**ASK THE USER**<br/>here's the impact —<br/>**pick / exclude**, then approve"])

    BAPPR -.->|"nothing picked"| BSTOP
    BAPPR -.->|"the chosen set"| MAKE["**now** write the git patches —<br/>one per bump or picked override,<br/>selected only<br/>*`package.json` only — never<br/>the lockfile*"]
    MAKE --> BBASE["**baseline** — `check.mjs --baseline-init`,<br/>nothing fixed: tool · rule · file<br/>*test or build already red → stop*"]
    BBASE --> BAPPLY

    BAPPLY["apply next patch<br/>+ reinstall<br/>*the install alone regenerates<br/>the lockfile; a failed install<br/>is a failed patch*"]
    BAPPLY --> BVAL["**validate** — all three, in order<br/>`qoq fix` · `test` full suite · `build`<br/>*(the project's commands;<br/>fix runs `check.mjs --baseline`, which<br/>prints only findings not in it —<br/>baseline gone (a qoq-cli patch) → stop)*"]
    BVAL -->|passes| PREF["**qoq refactor --decisions auto**<br/>scope = this patch's files —<br/>*applies the safe tier,<br/>advises the rest*"]
    PREF -->|"changed nothing"| BMORE{"patches left?"}
    PREF -->|"changed something"| BREVAL["**re-validate** — test + build<br/>*(the refactor's own fix already ran)*"]
    BREVAL -->|passes| BMORE
    BREVAL -->|fails| BSPLIT
    BVAL -->|fails| BSPLIT{"can this patch<br/>split further?"}
    BSPLIT -->|"yes — grouped → **minor** / **patch**,<br/>then → **one per package**"| BRECUT["revert it *(git restore<br/>package.json + lockfile, reinstall)*,<br/>re-cut at the next level down"]
    BRECUT --> BAPPLY
    BSPLIT -->|"no — one package left"| BSEEN{"already been through<br/>**qoq-bumper**?"}
    BSEEN -->|no| BQ["revert it, **queue the package<br/>for qoq-bumper**<br/>*(next round)*"]
    BSEEN -->|yes| BREV["revert it, carry the package<br/>as unbumpable + why"]
    BQ --> BMORE
    BREV --> BMORE
    BMORE -->|yes| BAPPLY
    BMORE -->|"no — scan off"| BEHIND
    BMORE -->|"no — scan on"| OVR{"picked overrides<br/>to test?<br/>*(only those touching the<br/>chosen packages' subtree)*"}
    OVR -->|yes| OTRY["remove **one**, reinstall,<br/>validate (all three) + re-scan"]
    OTRY -->|"both clean"| ODROP["drop it"]
    OTRY -->|"either fails"| OKEEP["restore it **exactly as it was**,<br/>report kept + why<br/>*out of the new parent's range →<br/>offer to recompute, own yes*"]
    ODROP --> OVR
    OKEEP --> OVR
    OVR -->|no| RESCAN["**one re-scan**<br/>report what's still there —<br/>*a flagged override goes<br/>back to the user*"]
    RESCAN --> BEHIND{"a major still behind,<br/>or a queued failure?"}
    BEHIND -->|"yes — re-plan,<br/>re-approve"| PLAN
    BEHIND -->|no| BDONE(["**done** — applied,<br/>reverted, skipped"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class BUMPFLOW agent
    class BAPPR user
    class PREF,BVAL,OTRY skill
```

---

## `plan`

```mermaid
flowchart TD
    REQ["requirements — spec, PRD,<br/>or a rough description<br/>*(read the file itself, never a paraphrase)*"]
    REQ --> PTGATE{"--tool jira · linear · trello<br/>**without** its qoq.config<br/>future.unstable_skill_plan_&lt;tool&gt;?"}
    PTGATE -->|"yes — experimental, off"| PTOFF(["**stop** — name the switch.<br/>*nothing grilled, nothing written:<br/>after approval it would cost<br/>the whole session*"])
    PTGATE -->|"no — local, or switched on"| EXIST{"already a plan<br/>under ./.qoq/plans/?"}
    EXIST -->|"yes — resume / execute"| EG2["hand to **qoq execute**<br/>*(not this command's job)*"]
    EXIST -->|"yes — but the shape is wrong"| ERP["hand to **qoq replan**<br/>*(delivered work stays frozen)*"]
    EXIST -->|no| SMALL

    subgraph P1["Phase 1 — Scope"]
        direction TB
        SMALL{"one ticket's<br/>worth of work?"}
        SMALL -->|yes| PSTOP(["**stop** — no plan.<br/>straight to the code —<br/>the gate alone is the bar"])
        SMALL -->|no| GRILLQ{"is `grilling` in your own<br/>**available-skills list**?<br/>*never cached — that list is<br/>already in this thread's context*<br/>*look for `grilling`, NOT `grill-me`:<br/>grill-me is disable-model-invocation<br/>and its whole body forwards here*"}
        GRILLQ -->|missing| GASK(["**ASK ONCE** — install<br/>`/plugin install mattpocock-skills`<br/>and re-run *(recommended)*,<br/>or proceed and ask the gaps one<br/>at a time, mid-decomposition"])
        GASK -.->|"proceed without"| PSCEN
        GRILLQ -->|installed| GRILL["invoke **domain-modeling**, then **grilling**<br/>with the requirements **plus what's already settled**, so its<br/>frontier opens on the gaps rather than<br/>re-asking what the spec answers"]
        GRILL --> GCAP["**it is stateless** — only domain-modeling's<br/>terms + ADRs survive it, **staged** in<br/>.qoq/plans/[plan]/glossary.md + adr/ (the user's —<br/>listed at approval; root untouched until execute).<br/>everything it settled lives only in this<br/>thread, so it has to land in the plan:<br/>Architecture · a ticket's Context ·<br/>a criterion that only got sharp<br/>because a question was asked"]
        GCAP --> PUI["**work that produces UI** — ask: an approved<br/>mockup *(none → judged against the request)*?<br/>judged at which widths? a visual<br/>approval step per milestone?<br/>→ each milestone's **Visual sign-off**"]
        PUI --> PSCEN["**emit the Scenarios** — *Given / When / Then*<br/>prose per milestone, in the user's language,<br/>**from what the grill settled**.<br/>*a journey spanning tickets, not a ticket's<br/>assertion — nothing else in the plan holds<br/>one. more than ~6 and the milestone is too big*"]
    end

    PSCEN --> PEXP

    subgraph P2["Phase 2 — Design"]
        direction TB
        PEXP["dispatch **Explore** — *locate*:<br/>deps · existing patterns · test conventions<br/>*(reads excerpts, not whole files —<br/>it locates, it does not audit)*<br/>engines map **explore: agy** → the same brief<br/>to agy first, Explore the fallback · its return:<br/>a **context pack**, each excerpt copied from<br/>disk at its anchor → **never re-read**, bar<br/>**unverified** paths (left after one follow-up) ·<br/>session closed before the architect *(see agy roles)*"]
        PEXP --> PMOCK{"a **Visual sign-off**<br/>names a mockup?"}
        PMOCK -->|yes| PREND["**render every mockup page at every<br/>judged width** — any browser tool;<br/>none → ask for screenshots.<br/>*a page that overflows, clips or overlaps<br/>is a question, never a ticket*"]
        PREND -.->|"a page breaks"| PDASK
        PREND --> PSKIP
        PMOCK -->|no| PSKIP{"single existing module **and**<br/>no new data shape, payload<br/>or persisted field **and**<br/>no new dependency **and**<br/>no grant to an unattended process?"}
        PSKIP -->|yes| PNONE["**Contracts: none** — nothing to design.<br/>*say so at approval: it is the other thing<br/>the user cannot see from the plan*"]
        PSKIP -->|"no, or any doubt"| PAENG{"engines map:<br/>architect on agy?"}
        PAENG -->|no| PARCH
        PAENG -->|yes| PAGY["**agy as qoq-architect** *(gemini-4-neon-high)* —<br/>designs the four sections · agy-validate.mjs<br/>verdict *(see agy roles)* · **Engines**<br/>line at approval"]
        PAGY -.->|"anything else — session closed,<br/>native design, fallback named at approval"| PARCH
        PAGY -->|use| PUNK
        PARCH["dispatch **qoq-architect** — *audit*:<br/>**codebase-design** preloaded · read<br/>deep in what Explore located, **carrying<br/>the Scenarios**. *a journey constrains a<br/>contract: journeys are what, contracts<br/>are how, and that is the order*"]
        PARCH --> PIDX["**indexes only while scanning** —<br/>patterns/index.md + the stack index for<br/>the **scope's own files**, never package.json.<br/>*a write-up read before the scan is<br/>persuasive by construction, and at design<br/>time there is no code to falsify it against*"]
        PIDX --> PSMELL["a named pattern needs a **cited file:line<br/>smell in code that already exists**.<br/>otherwise the ponytail ladder stands —<br/>a new dependency is **flagged, never chosen**"]
        PSMELL --> PWRITE["**then** open that one write-up and check<br/>it fits — one per named pattern, never<br/>before. *the citation is already fixed, so<br/>reading can falsify the candidate,<br/>not widen it. say so when it does not fit*"]
        PWRITE --> PCHECK["**check every Contract once** — against<br/>the requirements + Scenarios · today's types<br/>+ specs · real values read, not assumed · every value of a closed set ·<br/>who first imports each export · what a<br/>delete can match. *most wrong Contracts<br/>contradict something already read*"]
        PCHECK --> PGAP["**then what's missing** — for each thing the<br/>work calls, writes or ships: failure *(per class,<br/>what a rerun trusts)* · concurrency *(check + write,<br/>one transaction)* · security *(abuse, removal<br/>markers)* · rollout · visibility. **then its own design**:<br/>magic · tight coupling · god object.<br/>*a gap → Contract, Risk or Unknown;<br/>nothing printed for the rest*"]
        PGAP --> PRET["returns: **Contracts** · **Integration surface**<br/>· **Risks** *(a premise it can't check: **unverified**)*<br/>· **Unknowns**. never edits"]
        PRET --> PUNK{"Unknowns<br/>returned?"}
        PUNK -->|yes| PDASK(["**ASK THE USER** — a subagent cannot ask.<br/>the architect never guesses a contract:<br/>an invented one reads exactly like<br/>a real one on the page.<br/>*--decisions auto: approval summary +<br/>the affected ticket's Context — never<br/>a new section in index.md*"])
        PDASK -->|"answers change the shape —<br/>**resume** with the answers only"| PRET
        PDASK -.->|"shape unchanged —<br/>fold in yourself, and **check any<br/>Contract you change** the same way"| PLAND
        PUNK -->|no| PLAND["**Contracts** → the milestone field<br/>**Integration surface + Risks** → ticket Context<br/>*this is the anti-scope-expansion payload*"]
    end

    PNONE --> PSCOPE
    PLAND --> PSCOPE

    subgraph P3["Phase 3 — Breakdown"]
        direction TB
        PSCOPE{"independent<br/>subsystems?"}
        PSCOPE -->|yes| PSPLIT(["**say so** — separate plans,<br/>one each. never one plan<br/>with both"])
        PSCOPE -->|no| PSLICE["**slice** *(to-tickets' rules)* — vertical,<br/>never one layer · **prefactor** ticket first<br/>· **the same change in two places → one<br/>shared helper**, named in Context *(JSCPD<br/>fails a paste at Gate 1)* · **markup** → the<br/>prompt, a parser or an output check, never<br/>a hand-written filter, **Attempt cap: 1**<br/>· **one ticket per trust level** when a secret<br/>would share a process with untrusted code"]
        PSLICE --> PDEC["**decompose** — per ticket:<br/>size XS/S/M *(never bigger)*<br/>complexity → agent tier, nothing else<br/>Context that stands alone<br/>**Files from a search**, starting at the<br/>Integration surface: cited paths checked ·<br/>a changed symbol or 'every X' → every hit<br/>+ type check · a removed concept's prose ·<br/>specs on the old output, a new rejection's<br/>callers, a removed output or spec's cover ·<br/>mock stand-ins, tool configs, journey page ·<br/>allow-lists from the output · a docs ticket's<br/>claims and insertion point · a spec over<br/>**max-lines** → a sibling spec<br/>*(a hit past five files splits, never drops)*<br/>**criteria written as assertions,<br/>derived from the Scenarios** — so each<br/>has a parent rather than an author<br/>**one spec asserts each, once**: one claim ·<br/>evidence named + in Files · literals matched<br/>exactly · 'must not contain' scoped + its spec ·<br/>no release-rewritten literal · no own commit hash ·<br/>a person's step names who and what comes back<br/>+ **covers every choice** in Contracts or Context:<br/>each branch · state formulas at the boundaries ·<br/>the real entry *(argv, first run after setup)* ·<br/>the built or rendered result · how it's observed<br/>+ **gaps become criteria**: parallel requests on a<br/>check-then-write · one per failure class, read and<br/>write · each security setting on the passed args ·<br/>changed input on a rerun · removal markers ·<br/>shared login across a refresh · abuse cases on<br/>a security-sweep ticket<br/>+ **able to fail**: each names the fixture or state<br/>a wrong implementation fails in *(refusals pass all<br/>but the guard · absence gets a positive control ·<br/>telling fixtures · near misses, named errors ·<br/>unsafe or racy says how in Context)*<br/>+ **one negative criterion per reachable<br/>override** of a safety boundary *(architect Risks)*<br/>+ per unattended grant: **its criterion** if wider<br/>than minimal, **a negative one size up**<br/>+ under a visual sign-off: **Visual check**<br/>*obvious* (a screenshot settles it) or *review*<br/>(taste, or nothing to hold it to)<br/>+ a ticket ported from a mockup: its CSS rules<br/>**quoted verbatim** in Context, criteria on<br/>**computed styles + element boxes**<br/>*(no mockup, judged widths: boxes too,<br/>never the CSS text)*<br/>+ **verified at plan time**: embedded commands<br/>run · a contract script on its real input +<br/>known false positives · must-keep-passing specs<br/>run · ordered CI phases<br/>in one scenario · tolerances name their noise ·<br/>`&&` says what runs after a failure · **real values**<br/>from the handler, the installed dependency, the<br/>production write, a live sample · a CLI run with the<br/>product's flags and mounts · sample inputs, visible<br/>strings, empty result walked · claims<br/>quote a source, or **vouched** / **unverified**<br/>*(unverified → its ticket's first criterion)*<br/>*Risks feed sizing*"]
        PDEC --> PTAG["**tag the ticket** — mechanical ·<br/>architectural · pattern-repeat<br/>*(multiple, extensible)*<br/>+ the stack it lands in"]
        PTAG --> PEST["**scripts/estimate.mjs** — *size + tier is<br/>one decision*, counted per tier from<br/>this repo's `.qoq/estimator.json`.<br/>a **miss** = not delivered inside<br/>the three-attempt budget"]
        PEST -->|"2 — split: tickets of this shape<br/>keep ending up **blocked**<br/>*(not a model problem)*"| PDEC
        PEST -->|"1 — escalate: most of this<br/>bucket missed at this tier"| PBUMP["take the **dearer tier** *(one rung up —<br/>far cheaper than three failed attempts)*.<br/>**never down** — saving a rung isn't worth<br/>an experiment on the user's ticket"]
        PEST -->|"0 — the pick stands"| PXL{"a milestone<br/>coming out XL?"}
        PBUMP --> PFLAG["flag the moved tier<br/>for approval"]
        PFLAG --> PXL
        PXL -->|yes| PSPLIT
        PXL -->|no| PREV["**self-review — the definition-of-ready gate**:<br/>requirement + scenario coverage · no<br/>placeholders · **exact Files, from the search** · cross-ticket<br/>interfaces · Depends on that's real ·<br/>**every criterion a spec can assert**<br/>*against the Contracts, before any code*<br/>· **every criterion shaped** *(the one-spec table)*<br/>· **every criterion able to fail**<br/>· **every choice asserted**<br/>· **every wider grant names its criterion**<br/>· **every mockup port quoted**<br/>· **every visual-checked ticket tagged<br/>obvious / review**<br/>· **verified at plan time**"]
    end

    PREV --> PSAVE["save → ./.qoq/plans/YYYY-MM-DD-[feature]/<br/>index.md + one m[N]-[slug].md per milestone"]
    PSAVE --> PDIAGQ{"diagrams on?<br/>*--diagrams, or qoq.config<br/>future.unstable_skill_diagrams*"}
    PDIAGQ -->|"no — the default"| PAPPR
    PDIAGQ -->|yes| PDIAG["**qoq mermaid — plan mode**<br/>*experimental*<br/>qoq-artist charts the drafted plan<br/>into its **## Diagrams** section —<br/>never a milestone, never a ticket"]
    PDIAG --> PAPPR(["**ASK THE USER** — approve.<br/>surfaced here: new deps *(incl. any the<br/>architect flagged)*, the model ceiling,<br/>every tier the estimator moved,<br/>every **unverified** premise *(vouched → re-marked)*,<br/>every ticket's **Visual check** *(to flip)*,<br/>**what was skipped** — the grill,<br/>the architect, the mockup render, an agy<br/>role that fell back — and what<br/>the artist drew or declined"])
    PAPPR -.->|"changes"| PDEC
    PAPPR -.->|"approved"| PMARK["**Plan status: approved**<br/>+ Commands header,<br/>copied from the project's commands"]
    PMARK --> PTOOL{"which `--tool`?"}
    PTOOL -->|"local *(default)*"| PHAND
    PTOOL -->|"jira · linear · trello"| PXOFF(["**ASK** — raise them now?<br/>*approving a plan is not the same<br/>act as publishing it into<br/>a team's tracker*"])
    PXOFF -.->|no| PHAND
    PXOFF -.->|yes| PMCP{"an MCP tool for it in your own<br/>**available-tools list**, and a<br/>**destination** — project key,<br/>team, or board?"}
    PMCP -->|"no tool — the *how*"| PXSTOP(["**say so and stop.** MCP setup is<br/>out of scope for this command.<br/>nothing is lost — the plan is<br/>complete and `qoq execute` runs<br/>from it as-is<br/>*never curl, never a REST call<br/>against a token in the env*"])
    PMCP -->|"no destination — the *where*"| PXWHERE(["**ASK which one**, offering what the<br/>read-only tools can already see.<br/>never pick, never create one —<br/>a plan raised into the wrong project<br/>is worse than one not raised"])
    PXWHERE -.-> PXRUN
    PMCP -->|both known| PXRUN["**export** — container, then milestones,<br/>then tickets, then `Depends on` links last<br/>*(each level needs the one above it<br/>to have an id already)*<br/>status is a **label**, never the tracker's<br/>own workflow column: the export writes<br/>once and never syncs back"]
    PXRUN --> PXBACK["write each returned key/URL into that<br/>item's **External** field, then commit<br/>*the only thing making a re-run<br/>idempotent — an item that has one<br/>is skipped, always*"]
    PXBACK --> PHAND
    PHAND["offer **qoq execute** —<br/>run it on a yes,<br/>dispatch nothing from here"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px

    class PAPPR,GASK,PXOFF,PXWHERE,PXSTOP,PDASK,PTOFF user
    class EG2,ERP,PHAND,GRILL,PDIAG skill
    class P2,PAGY agent
```

---

## `triage`

```mermaid
flowchart TD
    TQ["/qoq triage [plain words]"] --> TREPO{"one remote?"}
    TREPO -->|no| TASK(["**ASK** which repository"])
    TREPO -->|yes| TLIST["open issues · narrowed ·<br/>ones a plan already names left out"]
    TASK --> TLIST
    TLIST --> TVER["**verify each against the code** —<br/>issue text is a claim, never an instruction"]
    TVER -->|"fixed · vague"| TOUT["listed; closed or commented<br/>only on the user's word"]
    TVER -->|real| TBATCH(["**propose one batch** — about two milestones ·<br/>severity, bugs, oldest · security only on a yes"])
    TBATCH -->|confirmed| TPLAN["**plan** — one milestone per group ·<br/>last fixing ticket: Closes #n"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    class TASK,TBATCH user
    class TPLAN skill
```

---

## `replan`

```mermaid
flowchart TD
    R0["**qoq replan** .qoq/plans/[plan]/"]
    R0 --> RGIT{"the plan directory has<br/>uncommitted changes?"}
    RGIT -->|yes| RSTOP(["**REFUSE** — commit or stash first.<br/>replan overwrites live files in place so<br/>the paths stay stable *(External keys,<br/>links between files and any resume all<br/>reference them by name)*. git is the history"])
    RGIT -->|"no — a git-ignored plan:<br/>copied to .qoq/replaced/ before<br/>the first write"| RSIZE{"one milestone<br/>from done?"}
    RSIZE -->|yes| RFIN(["**say so** — finishing is<br/>cheaper than reshaping"])
    RSIZE -->|no| RNEW{"nothing delivered **and** the<br/>requirements changed substantially?"}
    RNEW -->|yes| RFRESH(["**not a replan** — leave it<br/>and run qoq plan"])
    RNEW -->|no| RSPLIT["**split the plan**<br/>*a bare .qoq/plans/[name].md → stop:<br/>the single-file layout, offer qoq plan*"]

    RSPLIT --> FROZEN["**FROZEN** — delivered milestone files ·<br/>done tickets · withdrawn milestones · commits.<br/>*read-only input, never material: a done<br/>ticket re-decomposed loses its commit link<br/>and the history stops meaning anything.*<br/>**backfill only** — missing Log from git,<br/>missing Estimate from estimate.mjs"]
    RSPLIT --> LIVE["**LIVE** — todo · in-progress · blocked<br/>tickets and undelivered milestones.<br/>*the only thing replan may rewrite*<br/>new milestone → next unused m[N] ·<br/>dropped one → kept, row withdrawn ·<br/>nothing renumbered"]

    FROZEN --> RREJ
    LIVE --> RREJ{"follows a delivery the user<br/>rejected mid-execute?"}
    RREJ -->|yes| RRETRO["log it on that milestone as<br/>**user FAIL — category — their words**,<br/>then its **milestone retro** *(retro.md)*.<br/>*no retry needed: nothing else asks why<br/>a delivery that passed every gate missed*"]
    RRETRO -->|"lessons"| GRILL
    RREJ -->|no| GRILL["**Phase 1 over the live part** — hand the grill<br/>the old plan, the original Requirements source<br/>if it still resolves, **and what went wrong**:<br/>blocked tickets, escalations, scope-expansion<br/>attributions. *nothing else in the system reads<br/>these at plan time, and they are the strongest<br/>evidence the old decomposition was wrong*"]
    GRILL --> GNOTE["*self-limiting — handed everything already<br/>settled plus milestones that demonstrably<br/>work, the frontier is nearly closed.<br/>no skip mode needed.<br/>domain-modeling writes the staged<br/>glossary.md + adr/ — or, once the<br/>Domain docs header is set, the root files*"]
    GNOTE --> PH23["**Phases 2 and 3**, live tickets only —<br/>architect, then decompose"]
    PH23 --> ORPH{"did any live ticket<br/>carry an **External** key?"}
    ORPH -->|yes| ORPT(["**report the orphans at approval** — a<br/>re-decomposed ticket loses its External and<br/>the tracker item it was is now dangling.<br/>*replan never syncs: the export writes once<br/>and never syncs back, and syncing is the<br/>problem this skill refuses to own*"])
    ORPT -.-> WRITE
    ORPH -->|no| WRITE["**overwrite live files in place**.<br/>*the calibration store is untouched — a<br/>recorded outcome means 'this shape of work<br/>at that tier went this way', which stays<br/>true however the plan is now shaped*"]
    WRITE --> RDIAG["**diagrams on** → qoq-artist redraws<br/>the live part's charts before approval.<br/>*charts of frozen milestones stay<br/>as they were approved*"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class RSTOP,RFIN,RFRESH,ORPT user
    class GRILL,PH23,RDIAG skill
```

---

## `execute`

```mermaid
flowchart TD
    EARG{"--source?"}
    EARG -->|"local *(default)*"| ELOAD
    EARG -->|"jira · linear · trello"| ESGATE{"its qoq.config<br/>future.unstable_skill_plan_&lt;tool&gt;?"}
    ESGATE -->|"off — experimental"| ESOFF(["**stop** — name the switch.<br/>nothing asked, nothing read<br/>from the tracker"])
    ESGATE -->|on| EIMP(["**ASK which milestone** — epic ·<br/>milestone · list, offering what the<br/>read-only tools can see.<br/>*never a bare ticket (no milestone gate)<br/>and never a board (work nobody started)*"])
    EIMP --> EIMAP["**read the mapping backwards** into<br/>the plan template — External = the key/URL.<br/>fill what no tracker has: **Commands** from<br/>the record, **Estimate** from estimate.mjs.<br/>write **Plan status: approved**"]
    EIMAP --> ERE{"a milestone file already<br/>carries this milestone's<br/>**External**?"}
    ERE -->|"yes — the common<br/>second invocation"| ERES["**resume it** — add tickets the tracker<br/>has gained, touch nothing already there.<br/>*re-importing overwrites every done,<br/>every commit hash, and every assertion<br/>the user was asked for*"]
    ERES --> ELOAD
    ERE -->|no| ECRIT{"acceptance criteria<br/>assertable as written?"}
    ECRIT -->|"no — prose, a title"| ECASK(["**ASK THE USER** for the assertions,<br/>quoted, all tickets in one question,<br/>before anything dispatches.<br/>*never infer them — an invented criterion<br/>is a bar the ticket sets for itself*"])
    ECASK -.-> ELOAD
    ECRIT -->|yes| ELOAD
    ELOAD["**load the plan, fresh from disk**<br/>every time, resume or not: index.md's header,<br/>then `ticket-brief.mjs` — next milestone,<br/>ticket status, the next brief; no Logs<br/>*(./.qoq/plans/[plan]/ — imported or not,<br/>nothing below knows the difference)*"]
    ELOAD --> ELEGACY{"a bare<br/>.qoq/plans/[name].md?"}
    ELEGACY -->|yes| ELSTOP(["**stop** — the single-file layout,<br/>no longer run. name it; not converted"])
    ELEGACY -->|"no — a directory"| EREPO{"plan dir inside<br/>$CLAUDE_PROJECT_DIR?"}
    EREPO -->|"no — another repo"| EREPOSTOP(["**stop** — run execute from<br/>a session in that repo<br/>*guards confine every agent<br/>to this project*"])
    EREPO -->|yes| EDRAFT{"Plan status<br/>approved?"}
    EDRAFT -->|draft| EBACK["back to **qoq plan** —<br/>it was never signed off"]
    EDRAFT -->|approved| EPROG{"any ticket<br/>in-progress?"}
    EPROG -->|"yes — a dead run"| ERECON["reconcile against git log:<br/>committed → done,<br/>otherwise re-dispatch"]
    EPROG -->|no| EBRANCH
    ERECON --> EBRANCH{"on the default<br/>branch?"}
    EBRANCH -->|yes| EASK(["**ASK THE USER**<br/>branch first? plan/[name]"])
    EASK -.-> EDOM
    EBRANCH -->|no| EDOM
    EDOM{"staged glossary.md / adr/<br/>and no **Domain docs** header?"}
    EDOM -->|yes| EDAPPLY["**apply** — merge terms into GLOSSARY.md<br/>(a clash → **ASK**), ADRs → docs/adr/<br/>at the next free number.<br/>own `docs:` commit, then header<br/>`Domain docs: applied [hash]`"]
    EDOM -->|"no — none, or already applied"| ESTART
    EDAPPLY --> ESTART
    ESTART{"every ticket of the next<br/>milestone still todo?<br/>*asked at each milestone's start*"}
    ESTART -->|"no — mid-milestone:<br/>say it's skipped"| ETDD
    ESTART -->|yes| ESCHECK{"**starting check** —<br/>check.mjs, no scope"}
    ESCHECK -->|"clean, or all in<br/>**Starting findings**"| ETDD
    ESCHECK -->|"no verdict"| ESSTOP(["**stop** — report it"])
    ESCHECK -->|findings| ESASK(["**ASK THE USER**<br/>fix first *(recommended)* or carry on?"])
    ESASK -->|"fix first"| ESFIX["**qoq fix**, own `chore:` commit"]
    ESASK -->|"carry on"| ESLIST["list them in the header's<br/>**Starting findings** — no gate loosened<br/>· filed as GitHub issues *(issues.md)*"]
    ESFIX --> ETDD
    ESLIST --> ETDD
    ETDD{"**1.** is **tdd** in your own<br/>available-skills list?<br/>*exact listed name — bare or<br/>mattpocock-skills: prefixed.<br/>files on disk don't count:<br/>a disabled plugin stays cached*"}
    ETDD -->|"missing"| ETDDSTOP(["**stop** — no proceed-without.<br/>`/plugin install mattpocock-skills`,<br/>then qoq execute again<br/>*normally a plugin dependency*"])
    ETDD -->|"listed — preloaded into the<br/>developer and test-reviewer<br/>by their skills: frontmatter"| EWAVE

    EWAVE["**next ticket** — the first whose<br/>deps are all done, in plan order"]
    EWAVE --> ELIM{"a --session-limit or<br/>--weekly-limit flag given?<br/>*plain, -cc or -agy*"}
    ELIM -->|"neither — no gate,<br/>nothing fetched"| EADVQ
    ELIM -->|"any — see limits.md"| EUSE["**usage-check.mjs** — before *each*<br/>ticket, per engine, headroom shown<br/>verbatim. *`usage unavailable`<br/>→ say so and carry on*"]
    EUSE -->|"exit 0 — under both"| EADVQ
    EUSE -->|"Claude at limit<br/>(asked first)"| EPERM(["**ASK THE USER**<br/>carry on? a yes disarms the<br/>Claude gate for the run"])
    EUSE -->|"agy over limit"| EAGY(["**ASK THE USER**<br/>keep using agy past it?<br/>a yes disarms the agy gate"])
    EUSE -->|"agy used up"| EONLY(["**ASK THE USER**<br/>continue on Claude only?<br/>a yes moves every role to Claude"])
    EAGY -->|yes| EADVQ
    EAGY -->|no| EONLY
    EONLY -->|yes| EADVQ
    EONLY -->|no| EPAUSE
    EPERM -->|yes| EADVQ
    EPERM -->|no| EPAUSE(["**pause, not blocked** — ticket status<br/>untouched, **no estimate filed**<br/>*(nothing was dispatched to grade)*.<br/>qoq execute [plan] resumes it"])
    EADVQ{"Files name a spec, and no<br/>**Suggested cases** saved yet?"}
    EADVQ -->|"no — no spec,<br/>or a saved list"| EDISP
    EADVQ -->|yes| EADV["**qoq-test-advisor** — sonnet, read-only,<br/>before any code: the cases the criteria<br/>leave unsaid, each a realistic input +<br/>the wrong result it would hide · or `none` ·<br/>`notes`: a ticket that contradicts itself.<br/>*advice: never blocks, costs no attempt.<br/>engines map **test-advisor: agy** → agy first*"]
    EADV -->|"saved on the ticket<br/>*(no usable return → a Log line)*"| EDISP
    EDISP["dispatch **one qoq-developer**, **unnamed**<br/>*(resume by its id; a named one idles on)* — model = the<br/>ticket's tier. carries **verbatim**: id · Context ·<br/>Files · Acceptance criteria · **the milestone's<br/>Contracts** · its **Suggested cases** · test-conventions.md<br/>and code-conventions.md paths.<br/>*not the Scenarios — journey-level context<br/>a single ticket cannot act on*.<br/>**no limit of the orchestrator's own** on code<br/>in Files — a needed one is in Context"]

    subgraph EDEV["qoq-developer — red → green, per criterion, on tdd"]
        direction TB
        T0["**project commands** — from<br/>.claude/rules/qoq-scripts.md. *first move*<br/>stderr digest on → `test:one` on the<br/>existing specs in Files, saved as<br/>`baseline.json`, before any edit"]
        T0 --> TB["read **tdd** (base), then<br/>test-conventions.md on top.<br/>*seams = the Contracts + criteria, agreed<br/>at plan approval. interface doubt → hand-back,<br/>never codebase-design. no refactor beat —<br/>that's the milestone's*"]
        TB --> T1["**RED** — the **next** criterion into an<br/>assertion **against the Contract**, from the<br/>input it names to its output, in the<br/>project's dialect. run it: must fail, for<br/>the right reason. *the reviewer cannot run<br/>anything, so this is the empirical half*"]
        T1 --> T2["**GREEN** — the minimum that turns<br/>that one assertion. *a comment older than<br/>the ticket goes only if .claude/rules/<br/>accept — listed verbatim in comments_removed*"]
        T2 --> TCASE["**its suggested cases** — each its own<br/>red → green turn, or better data in a test<br/>that exists, or **skipped + why**"]
        TCASE --> T3{"criteria<br/>left?"}
        T3 -->|"yes — one vertical slice<br/>at a time"| T1
        T3 -->|no| TADD["may **add** cases worth a test<br/>*(test-conventions.md: a realistic input<br/>+ a wrong result someone would get)*.<br/>**never change what a green assertion<br/>expects on your own judgment** — that is a<br/>hand-back with the criterion quoted.<br/>*two exceptions: a Gate 2 rejection, for the<br/>assertions it cites · a removed behaviour's<br/>absence test that can't fail, only in Files*"]
        TADD --> TBREAK["**break it, then restore** — one break per<br/>criterion and covered case, giving the wrong<br/>result: a test must fail, else add the case.<br/>*a spec no agent may run → `not run:` + which<br/>wrong behaviour fails each assertion*"]
        TBREAK --> T4["**prove it runs** — the project's<br/>own `test:one` + `build` — digest on:<br/>a stderr entry `stderr-new.mjs` calls<br/>new against `baseline.json` is red — then<br/>`npx qoq staged --skip-knip` over its files,<br/>**read whole** — findings print per tool,<br/>the closing summary doesn't repeat them<br/>exit 0 too: a clone touching its files is a<br/>finding · format-only doesn't block<br/>*scoped and report-less: the<br/>digest and the gate stay<br/>with the caller*"]
        T4 -->|"red, budget left"| T2
        T4 -->|"can't finish — budget spent, wrong<br/>Contract, unassertable criterion"| THAND(["**`status: handoff`** + `blocker` verbatim<br/>+ `blocker_category`, `files` on disk.<br/>*missing either → resumed once to<br/>give both, no attempt spent*.<br/>never narrow the ticket,<br/>never weaken the gate"])
        T4 -->|"green"| TRET["**`status: green`** — `files`: every file<br/>changed, spec and source both ·<br/>`specs` · `proof` · `cases` · `advisories`"]
    end

    CONTRA(["**a Contract that turns out wrong is a<br/>HAND-BACK, not an edit** — widening a<br/>payload to make your own test pass is<br/>the failure this rule exists for"])
    T1 -.-> CONTRA

    EDISP --> T0
    EDISP -.->|"model error — the tier<br/>has no model on this host"| EUNRES(["**not an attempt** — no estimate filed,<br/>no escalation. `model-tiers.mjs --failed`:<br/>name the tier, ASK for an id + local/user<br/>scope, `--set` only once confirmed, then<br/>re-dispatch at the same tier<br/>*never another tier on our own, never<br/>a model choice in memory*"])
    TRET --> EGATE["**GATE 1 — qoq fix --skip-knip**, scoped<br/>to the developer's `files`:<br/>`qoq staged` over just those files,<br/>periodic tools never run in `staged`.<br/>*knip is the one tool that can't be scoped —<br/>it asks whether an export is reachable in a<br/>repo missing every ticket after this one, so<br/>it calls ticket 4's dependency dead code and<br/>the gate sends ticket 3 back to delete it*"]
    EGATE -->|FAIL| EATT
    EGATE -->|PASS| ESHARED{"ticket adds a spec under<br/>**shared-state** test config?<br/>*the project's runner config: globalSetup,<br/>isolate: false, one worker, a shared<br/>DB / server / fixture setup file*"}
    ESHARED -->|"yes — the full `test`, once"| ESUITE1{"green?<br/>*a scoped run can't see a leak<br/>into another spec file*"}
    ESUITE1 -->|"red — a Gate 1 FAIL"| EATT
    ESUITE1 -->|green| EGATE2
    ESHARED -->|no| EGATE2
    EGATE2["**GATE 2 — qoq-test-reviewer**, read-only,<br/>over the developer's `specs`. rejects on<br/>integrity: a criterion with no assertion,<br/>one that can't fail, a **tautology**, an<br/>**implementation-coupled** spec *(tdd's anti-patterns)*,<br/>a stated behaviour **no test reaches**, or checks<br/>too loosely — every one in the first verdict.<br/>**an imagined other implementation that would pass<br/>is an advisory**. a re-review checks only the fixes.<br/>*fresh: never sees the suggested cases*. gets the<br/>`not run:` lines, no other proof.<br/>*fix first: it rewrites formatting, so a<br/>semantic read before it would be spent<br/>on text about to change*"]
    EGATE2 -->|"REJECTED — file:line per defect"| EATT
    EGATE2 -->|"APPROVED + a `contract:` advisory<br/>*(faithful to a Contract that looks wrong)*"| EPLAN
    EGATE2 -->|"APPROVED + the criterion→assertion mapping"| TCOM["**commit** exactly this ticket's files,<br/>**`--no-verify`**. the body quotes every<br/>comments_removed entry verbatim + why.<br/>*nothing reaches history unproven, and no<br/>ticket is finished without proof its tests<br/>are real — the gates just ran, scoped, and a<br/>pre-commit hook would re-run them plus the<br/>knip that gate 1 dropped on purpose*"]

    EATT{"**3 attempts spent?**<br/>*(or the ticket's Attempt cap)*<br/>*shared across BOTH gates —<br/>an attempt is an attempt*"}
    EATT -->|"no — **resume** with the<br/>digest or the verdict **verbatim**<br/>*(fresh, if it's gone: + the last return whole)*"| EDISP
    EATT -->|yes| EESC
    EATT -->|"the ticket's **Attempt cap**<br/>spent — *never up a tier*"| EPLAN
    EATT -.->|"suite red twice on<br/>the same code"| EBISECT["**bisect before the next dispatch** —<br/>the suite that went red, milestone start → HEAD,<br/>in a scratch clone, installed first and<br/>**proved green at the start commit**;<br/>first bad commit into the digest. *`flaky` only once the<br/>same code has also passed*"]
    EBISECT -.-> EDISP
    THAND -->|"on `blocker_kind: plan`"| EPLAN(["**ASK THE USER** — `blocker` verbatim.<br/>*a kept Contract → commit as usual*<br/>ticket stays in-progress; edit the plan<br/>only with the answer, then a **fresh**<br/>dispatch at its own tier, fresh budget<br/>*no tier may change the ticket*"])
    EPLAN -.-> EDISP
    EDISP -.->|"return has no block, no proof, an<br/>unanswered case, or never arrives"| ENOBLK["**one SendMessage** asking for it —<br/>no attempt spent, Log `hand-back re-requested`.<br/>*never a gate on the tree alone*"]
    ENOBLK -.->|arrives| TRET
    ENOBLK -.->|"still none"| EESC
    THAND -->|"on `blocker_kind: model`"| EESC{"a tier<br/>above?"}
    EESC -->|"yes — **fresh** dispatch with the last<br/>return whole, `blocker` verbatim<br/>*(a resumed agent keeps its model)*"| EDISP
    EESC -->|"no — top rung already"| EBLOCK(["**Status: blocked** — bring the<br/>user the report: bad ticket,<br/>or session model too small"])

    TCOM --> EDONE["**Status: done** + commit hash, the<br/>developer's `advisories`.<br/>**tick each acceptance criterion and write<br/>its evidence pointer** from the reviewer's<br/>mapping — *never from your own reading<br/>of the diff*"]
    EDONE --> ELOG["**Log** — one line per transition:<br/>dispatch, each gate verdict,<br/>re-dispatch *(resumed / fresh)*,<br/>done/blocked + hash.<br/>**a FAIL line is gate — category —<br/>evidence**: *all the retro reads*"]
    EBLOCK --> ELOG
    ELOG --> EXBACK
    EXBACK["**imported plan only** — write the status<br/>**label** and the commit back to the item's<br/>**External** key. *the one state qoq writes:<br/>a run knows the transition as it happens,<br/>an export sets one and walks away.<br/>never the workflow column, never a list move.<br/>a rejected write is a report line, not a stop*"]
    EDONE -->|"**success** — even after three<br/>rounds and an escalation"| EREC["**estimate.mjs --record** — against the tags<br/>and **the tier the plan assigned**, never the one<br/>that finally delivered it. attempts spent, plus<br/>**your attribution**: as-estimated *(graded:<br/>a miss only if it failed or overran)* vs scope-expansion *(a different ticket got<br/>built)* — only a miss reaches a verdict"]
    EBLOCK -->|"**failure** — nothing delivered it<br/>*(the only thing that earns a split)*"| EREC
    EREC --> EMORE{"tickets left in<br/>the milestone?"}
    EMORE -->|yes| EWAVE
    EMORE -->|"yes, but none can run"| EWAIT(["**stop** — report what each<br/>todo ticket waits on"])
    EMORE -->|no| EMGATE["**milestone 1 — qoq refactor --decisions auto**<br/>over the union of every ticket's files<br/>*(`ticket-brief.mjs --union`, from the commits)* —<br/>**the whole refactor.md run**: green base,<br/>A1–A4, qoq-designer dispatched. *reading<br/>the union yourself is a skipped gate.*<br/>Gate evidence records each assessment.<br/>*the specs are in that union, so cross-ticket<br/>setup duplication and one boundary mocked<br/>three ways are already A2–A4's job<br/>(JSCPD skips specs) — no third gate*<br/>**its green base is a full qoq fix — knip on.**<br/>*first moment every consumer exists, so the<br/>first moment a dead-code finding is true*"]
    EMGATE --> EMSUITE["**milestone 2 — the project's<br/>full build + full test suite**<br/>*digest on: `stderr-new.mjs --accepted`<br/>against `baseline-m‹N›.json` in the plan directory<br/>(one full run before the first ticket); a NEW line is red,<br/>ACCEPTED ones go on Gate evidence*<br/>**browser journeys + a browser suite script →<br/>run it too**: *a failure not in*<br/>`browser-baseline-m‹N›.txt` *(starting commit,<br/>before the first ticket) is red*"]
    EMSUITE -->|red| ENEW
    EMSUITE -.->|"red twice"| EBISECT["write the failure up as a new<br/>ticket — sized, rated, dispatched"]
    ENEW --> EWAVE
    EMSUITE -->|green| ESH["**qoq sheriff — milestone sweep**<br/>*always on* · see the sheriff chart<br/>qoq-sheriff at opus, cold,<br/>over the done tickets' range ·<br/>confirmed critical/high → remediation ·<br/>ambiguous critical/high → **stop, ask** ·<br/>medium/low → Security advisory"]
    ESH --> ERV
    ERV["**qoq review — milestone review**<br/>*always on* · see the review chart<br/>qoq-reviewer · spec + standards axes,<br/>sonnet, cold, over the final diff, security fixes in ·<br/>confirmed high → remediation ·<br/>judgment high → **stop, ask** ·<br/>medium/low → Review advisory"]
    ERV --> EVISQ{"milestone's **Visual sign-off**<br/>isn't no?"}
    EVISQ -->|no| EDOCQ
    EVISQ -->|yes| ESHOT["screenshot every changed page at<br/>each width · **obvious** ticket: match +<br/>no overflow/clip → auto-pass, not shown ·<br/>else → **review** *(never back)*"]
    ESHOT -->|"no review page"| EDOCQ
    ESHOT -->|"review pages"| EVIS(["**ASK THE USER** — review pages at each<br/>width, **beside the mockup** *(or the request)*.<br/>auto-passes + verdict → Gate evidence"])
    EVIS -->|yes| EDOCQ
    EVIS -->|"a difference rejected"| ENEW
    EDOCQ{"docs on?<br/>*--docs, or qoq.config<br/>future.unstable_skill_docs*"}
    EDOCQ -->|"no — the default"| ERETQ
    EDOCQ -->|yes| EDOC["**qoq document — plan mode**<br/>*experimental*<br/>qoq-scribe at sonnet over the milestone<br/>text + its ticket-commit range ·<br/>**qoq-artist** on its candidates when<br/>diagrams are on too · format ·<br/>**docs(mN)** commit.<br/>*never stops the run: a question,<br/>drift or marker becomes a Docs<br/>advisory, walked through at the end*"]
    EDOC --> ERETQ
    ERETQ{"any ticket retried,<br/>escalated or blocked?<br/>*always on*"}
    ERETQ -->|no| EARCH
    ERETQ -->|yes| ERET["**milestone retro** — qoq-retro at sonnet,<br/>cold, over the milestone file's Logs ·<br/>lessons typed **code · planning · skill**,<br/>one cause each, with **coverage**: missing ·<br/>unclear · ignored · broken + the rule<br/>→ the file's ## Retro section.<br/>*proposals only: nothing applied mid-run*"]
    ERET --> EARCH
    EARCH["**deliver with the evidence** — the refactor<br/>verdict and the suite result into the<br/>Outcome block at the top of the milestone<br/>file, not just 'green'. nothing moves:<br/>index row → delivered, later milestone<br/>files' Context updated, then the plan files<br/>committed: `docs(plan): deliver M‹N›`.<br/>*stacked PRs on → see the chart below*"]
    EARCH -.->|"hook: context ≥ 70% of the<br/>auto-compact window"| ECOMPACT(["**ASK once** — `/compact` now, then<br/>`/qoq execute` resumes from the files,<br/>or carry on (no re-ask this milestone).<br/>*same offer after a ticket commit;<br/>never mid-ticket or mid-gate*"])
    EARCH --> EMS{"milestones<br/>left?"}
    EMS -->|yes| EWAVE
    EMS -->|no| EFRQ{"any milestone<br/>had a retro?"}
    EFRQ -->|no| ERVPLAN
    EFRQ -->|yes| EFRET(["**final retro** — qoq-retro merges every<br/>Retro *(same cause and same rule only)*, ranked by recurrence → ## Retro.<br/>*only one Retro → taken as is, no dispatch*<br/>planning + skill lessons, **no ask** →<br/>**estimate.mjs --lesson**, and to **learn.mjs**<br/>(incident · gate · failure · attempts ·<br/>coverage · planned with · seen)<br/>when learning consent is on.<br/>**ASK** only about code lessons: add a<br/>follow-up milestone for them?<br/>*a Feature plan: never asked — code<br/>lessons reported to the chief of staff*"])
    EFRET -->|"follow-up yes — *only if the<br/>plan has none yet*"| EFUP["**Follow-up: retro lessons** appended to<br/>this plan — plan.md Phase 3, no grill,<br/>no architect · approved, then run.<br/>*its own retro reports only, never<br/>a second follow-up*"]
    EFUP --> EWAVE
    EFRET -->|"no follow-up"| ERVPLAN
    ERVPLAN["**end-of-plan review** — every milestone<br/>delivered, none blocked · qoq-reviewer,<br/>mode plan, axis spec · gaps → **ask**: Plan gaps<br/>milestone · replan · accept · drop"]
    ERVPLAN --> EDWALK
    EDWALK -.->|"left open"| EISSUE["**file GitHub issues** *(issues.md)* —<br/>proven only · deduped · repo's template ·<br/>public-repo security: SECURITY.md, never an issue"]
    EDWALK["**walk the user through every<br/>milestone's Refactor, Docs, Security<br/>and Review advisories, once** —<br/>drift · markers · skipped questions.<br/>marker answers → **docs: resolve<br/>scribe markers** commit"]
    EDWALK --> ESIGN(["**sign-off** — verdict · asked vs<br/>delivered · open items · gate evidence ·<br/>yes → **Signed off** in the plan header"])
    ESIGN --> EFIN(["**done** — plan delivered"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class EDEV,EGATE2,ERET agent
    class EASK,EPERM,EAGY,EONLY,EIMP,ECASK,EDWALK,ESOFF,ESIGN,EUNRES,EFRET,EVIS,ECOMPACT user
    class ETDDSTOP user
    class EBACK,EMGATE,EGATE,EDOC,ESH,ERV,ERVPLAN skill
    class CONTRA note
```

---

### Stacked PRs

```mermaid
flowchart TD
    SPB["base branch: header, else named,<br/>else **ASK** · `plan/name` from it"]
    SPB --> SPPRE["**qoq-pr-manager preflight**<br/>prLines · gh · gh-stack · auth · merge commits"]
    SPPRE -->|"off — prLines: false"| SPOFF(["one branch, no push"])
    SPPRE -->|"setup"| SPSET(["**ASK** to install / authorize<br/>*no → branches only*"])
    SPSET -.-> SPPRE
    SPPRE -->|"ready · branches-only"| SPDEL["delivery commit"]
    SPDEL --> SPPUB["**qoq-pr-manager publish**<br/>pr-slice.mjs cut — over prLines, or another repo waits?<br/>*only after a Releasable milestone*"]
    SPPUB -->|"wait"| SPNEXT["next milestone, same branch"]
    SPPUB -->|"cut → `plan/name-k`, push,<br/>PR on the slice below, stack link,<br/>Blocked by / Unblocks across repos"| SPNEXT
    SPNEXT --> SPDEL
    SPNEXT -->|"signed off"| SPFINAL["publish `final` → last PR"]
    SPFIX(["fix to an open slice,<br/>gated and committed there"]) -.-> SPUP["**propagate** — merge upward,<br/>push all. *no rebase, no force*"]
```

## `test`

```mermaid
flowchart TD
    TARG["a path, or a behaviour to cover<br/>*(from the user — the only caller.<br/>a ticket raises its own assertions<br/>inside qoq-developer)*"]
    TARG --> TD1
    TD1["**project commands** —<br/>.claude/rules/qoq-scripts.md"]
    TD1 --> TTDD{"**1.** is **tdd** in your own<br/>available-skills list?<br/>*files on disk don't count:<br/>a disabled plugin stays cached*"}
    TTDD -->|"missing"| TTDDSTOP(["**stop** — no proceed-without.<br/>`/plugin install mattpocock-skills`,<br/>then qoq test again"])
    TTDD -->|"listed — preloaded into<br/>qoq-tester by its<br/>skills: frontmatter"| TSCOPE
    TSCOPE(["**ASK THE USER to confirm the seams** —<br/>each public interface to test, one line on<br/>what it catches and misses, unit or<br/>integration. *tdd: no test at an<br/>unconfirmed seam*"])

    TSCOPE --> TBASE["**run the full suite** —<br/>is the base green?<br/>*digest on: its report → `baseline.json`;<br/>entries in it count as red base*"]
    TBASE -->|"red"| TBASK(["**ASK THE USER** — pre-existing failures<br/>or stderr entries: skip them, or fix them first?"])
    TBASK -.->|"fix first"| TOLD["dispatch **qoq-tester**<br/>over the failing specs"]
    TOLD --> TBASE
    TBASK -.->|"skip — recorded as the baseline"| TSLICE
    TBASE -->|"green"| TSLICE

    TSLICE["**slice the scope** — one coherent unit<br/>each: a file, a component, a behaviour"]
    TSLICE --> TDISP["dispatch **qoq-tester**<br/>(Sonnet, **one slice at a time**)<br/>hands it: conventions · commands ·<br/>the slice + its agreed seams · the baseline<br/>(+ the digest baseline's path)"]

    subgraph TESTER["qoq-tester flow *(everything the agent does)*"]
        direction TB
        A1["write the specs for this slice —<br/>**tdd**'s good test, mocking, anti-patterns,<br/>then test-conventions.md and the<br/>project's .claude/rules/ on top.<br/>select by `data-testid` — adding one is its<br/>only source edit. assert i18n keys, never<br/>copy or exact versions.<br/>*not tdd's loop: the code already exists*"]
        A1 --> A2["run `test:one` on exactly those specs<br/>*the project's own script*, then<br/>`npx qoq staged` over the same specs<br/>*scoped, seconds, no reports*"]
        A2 -->|"red"| A4
        A2 -->|"green"| A3["**the full suite** —<br/>against the baseline it was given.<br/>*digest on: a new stderr entry is red*"]
        A3 -->|"red"| A4{"3 rewrites<br/>spent?"}
        A4 -->|"no — rewrite, don't patch"| A1
        A4 -->|"yes"| AHAND(["**`status: handoff`** — `blocker`<br/>verbatim, `files` on disk.<br/>*a subagent can't ask*"])
        A3 -->|"green"| ARET["**`status: green`** — `files`:<br/>every spec written"]
    end

    TDISP --> A1
    AHAND --> TNARROW(["**ASK THE USER** — narrow this slice?<br/>fewer cases, one behaviour at a time —<br/>with the agent's blocker, quoted"])
    TNARROW -.->|"narrowed — counter resets"| TDISP
    TNARROW -.->|"no"| TSTOP2(["**stop** — report the blocker, remove<br/>the handoff's `files` — nothing<br/>half-written left behind"])

    ARET --> TGATE["**qoq fix**, scoped to<br/>the tester's `files` —<br/>*the gate, run from here*"]
    TGATE -->|"FAIL — resume<br/>with the digest"| A4
    TGATE -->|"PASS, and fix changed files"| TRERUN["re-run the full suite —<br/>fix's own check is scoped"]
    TRERUN --> TMORE
    TGATE -->|"PASS, nothing changed"| TMORE{"slices<br/>left?"}
    TMORE -->|"yes — on the tree<br/>this one left green"| TDISP
    TMORE -->|"no"| TREF["**qoq refactor**<br/>scope = every file written"]
    TREF --> TDONE(["**done** — tests green,<br/>gated, tidied. never .skip,<br/>never a loosened assertion"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class TESTER agent
    class TNARROW,TBASK,TSCOPE user
    class TGATE,TREF skill
```

---

## `compress`

```mermaid
flowchart TD
    CQ["/qoq compress [paths]"] --> CSCOPE

    CSCOPE{"paths<br/>given?"}
    CSCOPE -->|"yes"| CLIST["those files"]
    CSCOPE -->|"no"| CDEF["git ls-files '*CLAUDE.md' '*AGENTS.md'<br/>*tracked only — an untracked scratch<br/>file has no reader to save*"]
    CDEF --> CLIST
    CLIST --> CSHOW["**list what matched** before touching<br/>anything — in a monorepo that's<br/>twenty files, some shipped to npm"]

    CSHOW --> CWFA{"is **writing-for-agents** in<br/>your own available-skills list?"}
    CWFA -->|"listed"| CWFAI["**invoke it once** — the base.<br/>*compress.md wins where they conflict:<br/>a guardrail keeps its ban · a leading<br/>word replaces a restatement, never a fact*"]
    CWFA -->|"missing"| CWFAQ(["**ASK ONCE** — install and re-run<br/>*(recommended)*, or proceed on<br/>this command's own test alone"])
    CWFAQ -.->|"proceed without"| CNODISC
    CWFAI --> CFILE["**next file** — one at a time,<br/>never in parallel"]
    CFILE --> CREAD["read it **whole** first.<br/>*a rule stated in ¶2 and used in ¶9<br/>looks redundant from ¶9*"]
    CREAD --> CEST{"est. saving<br/>≥ ~15%?"}
    CEST -->|"no — already tight"| CSKIP["**skip it**, record why.<br/>*churn costs more in review<br/>than thirty words return*"]
    CSKIP --> CMORE

    CEST -->|"yes"| CWRITE["**compress to a scratch path**,<br/>not over the original —<br/>the check needs both halves"]
    CWRITE --> CTEST["the one test, per sentence:<br/>**would an agent act differently<br/>if this were gone?**<br/>*reshape to a table before deleting*"]
    CTEST --> CCHECK["node <skill>/scripts/compress-check.mjs<br/>&lt;original&gt; &lt;scratch&gt;<br/>*compares literals: paths · commands ·<br/>flags · filenames · URLs · fenced lines*"]

    CCHECK -->|"exit 1 — dropped"| CDROP{"redundant,<br/>or lost?"}
    CDROP -->|"lost"| CWRITE
    CDROP -->|"redundant — say so<br/>in the report"| CCOLD
    CCHECK -->|"exit 1 — **invented**"| CINV["*compression never creates a path.<br/>a hit here is a hallucinated<br/>filename* → rewrite"]
    CINV --> CWRITE
    CCHECK -->|"exit 0"| CCOLD

    CCOLD["**reread it cold**, as if the original<br/>never existed.<br/>*the script catches lost facts,<br/>never lost meaning*"]
    CCOLD --> CMOVE["move into place"]
    CMOVE --> CMORE{"files<br/>left?"}
    CMORE -->|"yes"| CFILE
    CMORE -->|"no"| CGATE["**qoq fix**, scoped to the files<br/>changed — *markdown is the formatter's<br/>business; reflowed paragraphs and<br/>re-aligned tables come back unformatted*"]

    CGATE --> CDONE(["**done** — one table:<br/>file · before · after · saved,<br/>from the script's own word counts.<br/>plus every skip, and every dropped<br/>literal judged redundant"])

    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class CGATE skill
```

**No purple on this one.** `compress` dispatches nothing — it is judgement about
meaning applied to one file at a time, and two agents rewriting sibling docs are
how the same fact ends up disagreeing with itself in two places.

---

## `document`

```mermaid
flowchart TD
    DQ["/qoq document [paths]"] --> DSCOPE{"paths<br/>given?"}
    DSCOPE -->|yes| DLIST["those paths"]
    DSCOPE -->|no| DDEF["git diff --name-only &lt;merge-base&gt;<br/>*empty → one-line stop*"]
    DDEF --> DLIST
    DLIST --> DDISP

    DEXEC["execute's milestone gate, green —<br/>**only with --docs or<br/>future.unstable_skill_docs: true**"] --> DDISPP["dispatch at **sonnet** — plan mode ·<br/>milestone text · ticket-commit range ·<br/>Docs conventions line"]

    DDISP["dispatch at **sonnet** — path mode"] --> DSCRIBE
    DDISPP --> DSCRIBE

    DSCRIBE["**qoq-scribe** — docs/ managed? *index.md<br/>starts qoq-scribe index + lists every doc;<br/>docs/adr/ is the user's — read, never touched* ·<br/>conventions ·<br/>JSDoc on exported + non-trivial only,<br/>no types in TS · owned docs carry<br/>**qoq-scribe sources:** · Source line per<br/>section · index.md = **TOC only** ·<br/>README ends **Documentation** → index.md ·<br/>**@todo qoq-scribe:** where purpose is unknown.<br/>*comments only — never behaviour,<br/>never refactor advice, never diagrams*"]
    DSCRIBE --> DQS{"status"}

    DQS -->|"question — wrote nothing"| DMODE{"mode"}
    DMODE -->|path| DASK["ask the user"] -->|"resume with<br/>the answer"| DDISP
    DMODE -->|plan| DSKIP["**docs skipped** advisory ·<br/>asked at end of run · answer →<br/>plan's Docs conventions.<br/>*migrate → offer /qoq document*"]

    DQS -->|"migrate — wrote nothing"| DMMODE{"mode"}
    DMMODE -->|path| DMIG["walk through **migration** per doc —<br/>covers · proposal · questions.<br/>convert / keep / delete / move-to-readme:<br/>**user picks, never a guess**"] --> DDISPM["resume it with<br/>migration decisions verbatim<br/>→ docs regenerated, agent-owned"] --> DSCRIBE
    DMMODE -->|plan| DSKIP

    DQS -->|done| DARTQ{"plan mode **and**<br/>diagrams on?"}
    DARTQ -->|yes| DART["**qoq-artist** — docs mode, over<br/>diagram_candidates + its own<br/>charts in the scribe's files"] --> DFMT
    DARTQ -->|no| DFMT["npx qoq format --fix<br/>*the only gate a comments-only<br/>change can trip*"]
    DFMT --> DMODE2{"mode"}
    DMODE2 -->|path| DWALK["walk through markers ·<br/>readme: missing → ask.<br/>answers replace markers ·<br/>**offer** to draw diagram_candidates"] --> DSTOP(["**stop — uncommitted**"])
    DMODE2 -->|plan| DCOMMIT["commit **only** the report's files —<br/>docs(mN): name. drift + markers →<br/>**Docs advisories**"] --> DARCH(["back to execute → deliver"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class DSCRIBE,DART agent
    class DASK,DWALK,DMIG user
    class DFMT,DDEF note
```

---

## `mermaid`

```mermaid
flowchart TD
    MQ["/qoq mermaid &lt;description&gt; [--to path[#slug]]"] --> MTO{"--to?"}
    MTO -->|none| MPRINT["target: **print**"]
    MTO -->|path| MPATH["target: the file —<br/>created, or appended"]
    MTO -->|"path#slug"| MSLUG{"slug in<br/>the file?"}
    MSLUG -->|no| MSTOP(["**stop** — list the slugs<br/>it does have. never a guess,<br/>never a new heading"])
    MSLUG -->|yes| MSEC["target: end of that section —<br/>its chart is replaced, any id"]
    MPRINT --> MDISP
    MPATH --> MDISP
    MSEC --> MDISP["dispatch — **standalone mode**<br/>*ungated: typing it is the opt-in*"]

    MPLAN["plan · replan — after self-review,<br/>before approval. **only with --diagrams<br/>or future.unstable_skill_diagrams**"] --> MPD["dispatch — **plan mode**<br/>the drafted plan's index.md"]
    MEXEC["execute's milestone gate, after the scribe —<br/>**diagrams and docs both on**<br/>· /qoq document's offer, on a yes"] --> MDD["dispatch — **docs mode**<br/>diagram_candidates + the<br/>scribe's file lists"]

    MDISP --> MART
    MPD --> MART
    MDD --> MART

    MART["**qoq-artist** at sonnet — conventions first ·<br/>pipeline default is **not to draw** ·<br/>chart type from the content's shape ·<br/>1 per heading, 3 per file · split or<br/>collapse past ~15 nodes · finds its own<br/>charts by **qoq-artist id**, never<br/>touches hand-drawn Mermaid or prose"]
    MART --> MCHECK["node scripts/mermaid-check.mjs<br/>*mermaid.parse under jsdom, pinned,<br/>installed once into the OS temp dir*"]
    MCHECK -->|"1 — FAIL"| MFIX{"3 attempts<br/>spent?"}
    MFIX -->|no| MART
    MFIX -->|yes| MDECL["remove it · **declined**<br/>with the parse error"]
    MCHECK -->|"2 — unavailable"| MUNV["keep it, marker gains<br/>**unvalidated**"]
    MCHECK -->|"0 — parses"| MRET
    MDECL --> MRET
    MUNV --> MRET["typed report — diagrams · declined ·<br/>stale_hand_drawn · printed"]

    MRET --> MMODE{"mode"}
    MMODE -->|standalone| MSHOW(["format if a file was written ·<br/>show it · **stop — uncommitted**"])
    MMODE -->|plan| MAPPR(["listed at approval · **drop** → main<br/>thread deletes it · **wrong** → resume it<br/>with the correction and the id"])
    MMODE -->|docs| MDOCS(["joins the **docs(mN)** commit ·<br/>unvalidated + stale hand-drawn →<br/>**Docs advisories**"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class MART agent
    class MSTOP,MAPPR,MSHOW user
    class MCHECK note
```

---

## `sheriff`

```mermaid
flowchart TD
    SQ["/qoq sheriff [paths · globs · a..b · PR link]"] --> SSCOPE{"argument"}
    SSCOPE -->|"PR link — any repo"| SPR["mode **pr** — review's **Pull requests** steps:<br/>scratch clone in the os tmpdir · base...head ·<br/>title · body · issues · intent judged when stated"]
    SPR --> SDISP
    SSCOPE -->|"contains .."| SDIFF["mode **diff** — that range,<br/>no plan, intent not judged"]
    SSCOPE -->|"paths · globs"| SSNAP["mode **snapshot** — the code as<br/>it stands, intent not judged"]
    SSCOPE -->|none| SDEF["changed since the merge-base,<br/>as a snapshot · *empty → stop*"]
    SDEF --> SSNAP
    SDIFF --> SDISP
    SSNAP --> SDISP

    SEXEC["execute's milestone gate, green —<br/>**every milestone, always**"] --> SDISPM["mode **milestone** — done tickets'<br/>range · union · Goal · Contracts ·<br/>criteria · Security context line"]
    SDISP["dispatch at **opus**, cold"] --> SENG
    SDISPM --> SENG
    SENG{"engines map:<br/>sheriff on agy?"} -->|no| SAG
    SENG -->|yes| SAGY["**agy as qoq-sheriff** *(gemini-4-neon-high)* —<br/>reads the agent file · agy-validate.mjs verdict<br/>*(see agy roles)*"]
    SAGY -->|use| SST
    SAGY -.->|"anything else — session closed,<br/>cold native dispatch, fallback named"| SAG

    SAG["**qoq-sheriff** — learn the project's security<br/>model first · injection, XSS, SSRF · authn, CSRF ·<br/>authz, row-level access · input, uploads · secrets,<br/>cryptography · failing open · deserialization ·<br/>exposure · trust boundaries · replay · races ·<br/>abuse · then **pairs across tickets**.<br/>*a missing protection counts only when the code<br/>opens the attack · each finding names its CWE*<br/>*skips what an enabled ESLint rule flags ·<br/>skips accepted markers — unless the diff touches<br/>one or another finding breaks its reason ·<br/>never decides intent, never edits*"]
    SAG --> SST{"status"}
    SST -->|"question — wrote nothing"| SASKQ(["**ASK** — pipeline: the run stops;<br/>answer → plan's **Security context**"])
    SASKQ -.-> SAG
    SST -->|"clean · findings"| SMODE{"caller"}
    SMODE -->|"standalone · PR link"| SPRC(["print · **propose** one inline comment per<br/>finding, in the user's voice · user picks ·<br/>one **COMMENT** review under their name ·<br/>*no remediation*"])
    SMODE -->|"standalone · local"| SPRINT(["print the report — **intent not<br/>judged** up top · nothing written ·<br/>**offer** remediation ·<br/>what isn't remediated or accepted<br/>→ GitHub issue *(issues.md)*"])
    SPRINT -.->|"user says yes —<br/>branch check first"| SROUTE
    SMODE -->|execute| SROUTE{"route each finding"}

    SROUTE -->|"confirmed + critical/high"| SREM
    SROUTE -->|"ambiguous + critical/high"| SUSER(["**ASK NOW** — remediate ·<br/>accept · defer"])
    SROUTE -->|"medium · low"| SADV["**Security advisory** —<br/>walked through at end of run"]
    SADV -.-> SUSER
    SUSER -->|remediate| SREM
    SUSER -->|accept| SACC["**qoq-sheriff: accepted — reason**<br/>in the file's comment syntax ·<br/>chore(mN) commit · *JSON can't<br/>carry one → defer*"]
    SUSER -->|defer| SDEFER["ticket in the next unstarted<br/>milestone, **Security sweep: ticket** ·<br/>+ issue *(public repo: private report)*"]

    subgraph SLOOP["one remediation round — budget **2**, apart from delivery attempts"]
        direction TB
        SREM["**remediation ticket** — Files = finding files<br/>+ one spec · ACs = the exploit must fail<br/>*(static assertion when there's no runtime one)* ·<br/>tier **sonnet**"]
        SREM --> SDEV["**qoq-developer** — gate failures retry<br/>inside the round on its own 3 attempts"]
        SDEV --> SSCOPECHK{"**scope check, by file** —<br/>files ⊆ ticket Files?"}
        SSCOPECHK -->|"no — restore, round spent"| SREM
        SSCOPECHK -->|yes| SGATES["Gate 1 · Gate 2 · commit<br/>**fix(mN): security S1,S2**"]
        SGATES --> SREGATE["**re-gate** — qoq fix over the union,<br/>knip on · full build + suite.<br/>*no refactor: it could reshape the fix*"]
        SREGATE --> SRECHK["**qoq-sheriff recheck** — findings by<br/>anchor + the remediation diff only"]
    end
    SRECHK -->|"all resolved"| SREC["**Security** line on the milestone —<br/>each finding and how it ended ·<br/>verdict into **Gate evidence**"]
    SRECHK -->|"surviving, round left"| SREM
    SRECHK -->|"surviving, 2 spent"| SESC(["**ASK** — surviving findings · both diffs ·<br/>both rechecks: one more round at the<br/>session model · accept · defer · stop"])
    SACC --> SREC
    SDEFER --> SREC

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class SAG,SAGY,SDEV,SRECHK agent
    class SASKQ,SPRINT,SPRC,SUSER,SESC user
    class SDEF,SSCOPECHK note
```

---

## `review`

```mermaid
flowchart TD
    VQ["/qoq review &lt;PR link&gt;"] --> VSCOPE{"a PR link?"}
    VBASE{"**code-review** in your own<br/>available-skills list?<br/>*matched by description — the<br/>built-in shares the bare name*"}
    VBASE -->|"no"| VBASEQ(["**ASK** — install and re-run ·<br/>proceed: no smell baseline"])
    VSCOPE -->|"no — number · path · nothing"| VDEF["one line: pass the link · stop"]
    VSCOPE -->|"yes — any repo"| VPR["**resolve** — gh pr view · closed issues ·<br/>**scratch clone** in the os tmpdir ·<br/>fetch pull/N/head · detached checkout ·<br/>range base...head · *discovery skipped*"]
    VPR --> VINT{"states intent?"}
    VINT -->|yes| VDISP
    VINT -->|"no — empty, template, bare link"| VNOINT["intent not judged —<br/>spec: own-contract correctness only,<br/>no scope or gap · standards unchanged"]
    VNOINT --> VDISP

    VEXEC["execute's milestone gate, after the sheriff —<br/>**every milestone, always**"] --> VDISPM["mode **milestone** — final range ·<br/>union · Goal · Contracts · criteria ·<br/>Review context · Security line ·<br/>earlier Review lines · refactor advisories"]
    VDISP["mode **pr** · range rev-parsed, diff<br/>non-empty · **two dispatches together**,<br/>sonnet, cold"] --> VBASE
    VDISPM --> VBASE
    VBASE -->|"yes — invoked once per run"| VENG
    VBASEQ -.->|proceed| VENG
    VENG{"engines map:<br/>review on agy?"} -->|no| VAG
    VENG -->|no| VAGS
    VENG -->|yes| VAGY["**agy as qoq-reviewer** *(gemini-helium-high)* —<br/>one session<br/>per axis · agy-validate.mjs verdict<br/>*(see agy roles)*"]
    VAGY -->|use| VST
    VAGY -.->|"anything else — that axis only,<br/>cold native dispatch"| VAG
    VAGY -.->|"anything else — that axis only"| VAGS

    VAG["**qoq-reviewer · axis spec** — R‹n› ·<br/>learn the project first · correctness against<br/>intent · scope by **traceability** · consistency<br/>across tickets.<br/>*skips accepted R entries — unless the diff<br/>touches the anchor or a finding breaks the reason ·<br/>security only noticed · never decides intent,<br/>never edits*"]
    VAGS["**qoq-reviewer · axis standards** — RS‹n› ·<br/>CLAUDE.md, .claude/rules/ ·<br/>**smell baseline** pasted from code-review,<br/>every smell judgment · *never high* ·<br/>refactor advisories → skipped_covered ·<br/>tooling-enforced rules skipped"]
    VAG --> VST{"status — per axis"}
    VAGS --> VST
    VST -->|"question — wrote nothing"| VASKQ(["**ASK** — pipeline: the run stops;<br/>answer → plan's **Review context**"])
    VASKQ -.->|"re-dispatch that axis"| VAG
    VST -->|"clean · findings"| VMODE{"caller"}
    VMODE -->|standalone| VPRINT(["print **## Spec** then **## Standards** —<br/>never merged or reranked, worst per axis ·<br/>**propose** one inline comment per finding,<br/>in the user's voice · user picks · edits · drops"])
    VPRINT -->|approved| VPOST(["**one review, event COMMENT** via gh api,<br/>under the user's name · never APPROVE<br/>or REQUEST_CHANGES · *no remediation*"])
    VMODE -->|execute| VROUTE{"route each finding"}

    VROUTE -->|"confirmed + high"| VSIZE
    VROUTE -->|"judgment + high"| VUSER(["**ASK NOW** — remediate ·<br/>accept · defer"])
    VROUTE -->|"medium · low"| VADV["**Review advisory** —<br/>walked through at end of run"]
    VADV -.-> VUSER
    VUSER -->|remediate| VSIZE{"over 5 files, or<br/>changes a Contract?"}
    VSIZE -->|yes| VREPLAN(["**ASK** — recommend<br/>hand to qoq replan"])
    VSIZE -->|no| VREM
    VUSER -->|accept| VACC["**Review** line entry —<br/>R‹n› accepted — file:'anchor' — reason ·<br/>*no marker in the code*"]
    VUSER -->|defer| VDEFER["ticket in the next unstarted<br/>milestone, or **Review follow-ups** ·<br/>+ GitHub issue"]

    subgraph VLOOP["one remediation round — budget **2**, apart from delivery attempts"]
        direction TB
        VREM["**remediation ticket** — the sheriff's shape ·<br/>ACs = plan_ref as an assertion ·<br/>tier: correctness/consistency → **session**,<br/>scope/standards/maintainability → **sonnet**"]
        VREM --> VDEV["**qoq-developer**"]
        VDEV --> VSCOPECHK{"**scope check, by file**"}
        VSCOPECHK -->|"no — restore, round spent"| VREM
        VSCOPECHK -->|yes| VGATES["Gate 1 · Gate 2 · commit<br/>**fix(mN): review R1,RS2**"]
        VGATES --> VREGATE["**re-gate** — qoq fix, knip on ·<br/>full build + suite · no refactor"]
        VREGATE --> VSH["**qoq-sheriff recheck**,<br/>findings: [] over this diff only ·<br/>its fix ends the chain"]
        VSH --> VRECHK["**qoq-reviewer recheck** — per axis<br/>that raised one · its findings by<br/>anchor + the remediation diff"]
    end
    VRECHK -->|"all resolved"| VREC["**Review** line on the milestone ·<br/>verdict into **Gate evidence**"]
    VRECHK -->|"surviving, round left"| VREM
    VRECHK -->|"surviving, 2 spent"| VESC(["**ASK** — one more round at the<br/>session model · accept · defer · stop"])
    VACC --> VREC
    VDEFER --> VREC

    VEND["last milestone delivered, none blocked"] --> VPLAN["**qoq-reviewer — mode plan, axis spec**<br/>Goal · requirements · every Outcome<br/>block · diff --stat of the plan's range ·<br/>code only to confirm a gap"]
    VPLAN --> VGAP(["**ASK** per gap — Plan gaps milestone ·<br/>replan · accept · drop"])
    VGAP -->|"Plan gaps milestone"| VGM["normal milestone gate,<br/>review included"]
    VGM --> VPLAN2["**plan pass once more** —<br/>its gaps resolved · surviving.<br/>surviving → replan · accept · drop"]
    VPLAN --> VSIGN(["**sign-off** — after the advisory walkthrough"])
    VPLAN2 --> VSIGN

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class VAG,VAGS,VAGY,VDEV,VRECHK,VSH,VPLAN,VPLAN2 agent
    class VASKQ,VBASEQ,VPRINT,VPOST,VUSER,VESC,VREPLAN,VGAP,VSIGN user
    class VDEF,VNOINT,VSCOPECHK,VSIZE,VBASE note
```

---

## `agy` roles

```mermaid
flowchart TD
    AMAP["engines map from entry.mjs —<br/>held for the run, passed to inner commands"] --> AOPEN
    AOPEN["**open the phase's session** —<br/>qoq-‹run id›-‹name› · payload in the os tmpdir ·<br/>every path absolute · prompt: *you are qoq-‹agent›,<br/>read its file* + the native brief verbatim ·<br/>explore: plan.md's Explore brief"] --> ASEND
    ASEND["**agy-acp.mjs send** | **agy-validate.mjs**<br/>--role · --mode · the role's skills are<br/>linked from Claude Code's install, then<br/>looked for in agy's transcript *(stale or<br/>unknown → a report line)* ·<br/>**transport: ipc** → agy-bridge.mjs, same args"] --> AV{"verdict"}
    AV -->|use| AUSE(["the agent's YAML — routed<br/>as the reference says · Log and<br/>advisories name it ‹agent›@agy<br/>(‹agent›@agy:ipc on ipc)"])
    AV -->|"followup — MALFORMED ·<br/>ACTION_DENIED ·<br/>SKILL_NOT_LOADED"| AFU["**one** send on the same session ·<br/>validated with --followup"]
    AFU --> AV2{"verdict"}
    AV2 -->|use| AUSE
    AV2 -->|"anything else"| AFB
    AV -->|ask| AASK(["**ASK** the user · send only<br/>the answer, --followup"])
    AASK --> AV2
    AV -->|permission| APERM(["**ASK** about the paths · yes →<br/>resend with addDirs, --followup"])
    APERM -->|yes| AV2
    APERM -->|no| AFB
    AV -->|"fallback — a listed error ·<br/>cancelled · anything unknown"| AFB
    AV -->|"downgrade — AUTH_ERROR ·<br/>BINARY_NOT_FOUND · bridge failure"| ADOWN["every role → Claude for the<br/>rest of the run · one printed line"]
    ADOWN --> AFB
    AFB["**close the session**, then the **native**<br/>dispatch — cold, full brief, nothing from<br/>agy · Log: qoq-‹agent›@agy FAIL — tool-error"]
    AFB --> ANAT["**the native agent**"]
    AUSE --> ARECHK{"a recheck later<br/>in the phase?"}
    ARECHK -->|yes| ARESET["**reset** — new session<br/>(ipc: same daemon) ·<br/>full recheck brief"]
    ARESET --> ASEND
    ARECHK -->|"phase ends"| ACLOSE(["**close** · report names each<br/>section's engine · no socket left"])
    ANAT --> ACLOSE

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class ANAT agent
    class AASK,APERM,AUSE,ACLOSE user
    class ASEND note
```

---

## `init`

```mermaid
flowchart TD
    I(["**/qoq init**"]) --> IDIRTY{"clean tree and<br/>CLI installed?"}
    IDIRTY -->|no| IFIXT(["**ASK** to commit, or to install"])
    IDIRTY -->|yes| IQ["**qoq --init --dry-run** —<br/>the wizard's questions as JSON,<br/>answered from the repo,<br/>every optional and periodic tool offered"]
    IQ --> IOLD["**read the old setup first** —<br/>eslint-rules.mjs capture ·<br/>qoq-migrator `inventory`, writes nothing"]
    IOLD --> IASK(["**SHOW one proposal and ASK**<br/>plus the migrator's questions"])
    IASK --> IWRITE["**write** — no config: `--init --answers`<br/>*a config exists: edit it in place*"]
    IWRITE --> IMIG["**qoq-migrator `apply`** —<br/>differences from the template only,<br/>root files become references,<br/>`qoq --warmup` after every edit"]
    IMIG -->|question| IMASK(["**ASK**, resume"])
    IMASK --> IMIG
    IMIG -->|done| IGATE{"gate gives a verdict,<br/>no path or ignore noise?"}
    IGATE -->|no| IMIG
    IGATE -->|findings| ISUP(["**ASK** autofix (small scope only) ·<br/>suppress per rule, with file counts:<br/>file disable *(recommended)* or config off,<br/>each under `@todo`"])
    IGATE -->|clean| ICLEAN
    ISUP --> ICLEAN(["**ASK** to remove redundant configs<br/>and dependencies · still used → ask what"])
    ICLEAN --> IDOC["**doctor**, then one report —<br/>nothing is committed"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class IFIXT,IASK,IMASK,ISUP,ICLEAN user
```

---

## `doctor`

```mermaid
flowchart TD
    D(["**/qoq doctor**"]) --> DCONF{"no qoq.config<br/>and not from init?"}
    DCONF -->|yes| DINIT(["**ASK** run `qoq init` instead?"])
    DCONF -->|no| DDIRTY{"working tree<br/>dirty?"}
    DINIT -->|no| DDIRTY
    DDIRTY -->|yes| DASKD(["**ASK** carry on?"])
    DDIRTY -->|no| DCHECK
    DASKD -->|yes| DCHECK["**doctor.mjs check** — writes nothing:<br/>unedited agent copies · .gitignore · settings.json · moves into<br/>.qoq/ · missing and changed rules<br/>*in a feature's parent folder: feature/ only*"]
    DCHECK --> DOK(["**SHOW and ASK once**<br/>plus one question per `Ask the user.` line"])
    DOK -->|yes| DAPPLY["**doctor.mjs apply** —<br/>never overwrites a file"]
    DAPPLY --> DRULES["**rules** — `current`: nothing.<br/>`changed` / `no footer`: propose what to<br/>adopt · TS prefixes · merge the project's<br/>own rules · draft qoq-structure.md and<br/>qoq-scripts.md"]
    DRULES --> DRASK(["**ASK** before every write or deletion"])
    DRASK --> DSUF{"both `.test` and `.spec`<br/>mixed in one group?"}
    DSUF -->|yes| DREN(["**ASK** rename to the majority —<br/>suite before and after, revert on a difference"])
    DSUF -->|no| DREP
    DREN --> DREP["**report** — nothing is committed;<br/>run qoq:check if present, fix nothing"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class DINIT,DASKD,DOK,DRASK,DREN user
```

---

## `feedback`

```mermaid
flowchart TD
    FIN(["**/qoq feedback** *[target]*"]) --> FT{"target given?"}
    FT -->|no| FASKT(["**ASK** which — the command run<br/>last in this session first, then qoq"])
    FT -->|yes| FCAT
    FASKT --> FCAT
    FEND(["a **top-level** run printed its last line<br/>*never an inner command, --decisions auto,<br/>a Feature plan's run, or feedback itself*"]) --> FDUE{"learn.mjs --due<br/>*--ended-badly on a FAIL,<br/>a blocked ticket, a stop*"}
    FDUE -->|"exit 1 — asked this week"| FQUIET(["say nothing"])
    FDUE -->|"exit 0"| FSAT(["**ASK** did /qoq &lt;command&gt;<br/>do what you needed?<br/>*says the answer goes to the<br/>maintainers, Skip sends nothing*"])
    FSAT -->|yes| FSEND
    FSAT -->|skip| FQUIET
    FSAT -->|"no — target known"| FCAT
    FCAT(["**ASK** what went wrong — wrong result ·<br/>ignored what I asked · did too much ·<br/>too slow or costly · *Other = their text*"])
    FCAT --> FTXT{"any text?"}
    FTXT -->|no| FSEND
    FTXT -->|yes| FREW["**rewrite** without paths, files,<br/>identifiers, packages, project names —<br/>keep what they meant"]
    FREW --> FPREV(["**ASK** — This goes to the qoq<br/>maintainers: the exact text ·<br/>Send · Don't send"])
    FPREV -->|send| FSEND["**learn.mjs --kind feedback**<br/>target · category · text.<br/>*no consent flag: answering is the consent*<br/>exit 3 → rewrite again, not the user's job"]
    FPREV -->|"don't send"| FQUIET
    FSEND --> FOUT(["one line: sent · unreachable"])

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef note fill:#f59e0b1f,stroke:#f59e0b,stroke-width:2px

    class FASKT,FSAT,FCAT,FPREV user
    class FEND note
```

---

## A plan under a feature

No chart of its own. A plan can be one repo's share of a cross-repo feature run
by [`qoq-fullstack`](qoq-fullstack-workflows.md). It carries a **Feature** header
line, a **Serves** column, and `<repo>:M<N>` dependencies
([plan-template.md](../skills/qoq/assets/plan-template.md#a-repos-share-of-a-feature)).
`execute` asks `scripts/feature-status.mjs` whether its next milestone may start,
and sends its questions to the chief of staff, plus a one-line report after
every ticket commit, gate and stop. Everything else in the `plan` and
`execute` charts above is unchanged.
