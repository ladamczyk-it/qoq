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

[Diagram source (Mermaid)](./diagrams/qoq-index.mmd)

---

## `fix`

[Diagram source (Mermaid)](./diagrams/qoq-fix.mmd)

### Where the scoped gate runs

[Diagram source (Mermaid)](./diagrams/qoq-fix-writers.mmd)

---

## `refactor`

[Diagram source (Mermaid)](./diagrams/qoq-refactor.mmd)

---

## `bump`

[Diagram source (Mermaid)](./diagrams/qoq-bump.mmd)

---

## `plan`

[Diagram source (Mermaid)](./diagrams/qoq-plan.mmd)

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

[Diagram source (Mermaid)](./diagrams/qoq-replan.mmd)

---

## `execute`

[Diagram source (Mermaid)](./diagrams/qoq-execute.mmd)

---

### Stacked PRs

[Diagram source (Mermaid)](./diagrams/qoq-execute-branches.mmd)

## `test`

[Diagram source (Mermaid)](./diagrams/qoq-test.mmd)

---

## `compress`

[Diagram source (Mermaid)](./diagrams/qoq-compress.mmd)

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
