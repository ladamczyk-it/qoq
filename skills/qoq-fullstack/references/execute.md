# `/qoq-fullstack execute` — approved repo plans in, a delivered feature out

Read [SKILL.md](../SKILL.md)'s entry, state, session and setup rules first. This
file assumes them.

**Open with one line:** _This run only coordinates. The decisions are made in
each repo's own Opus session, so a cheaper model is enough here, and we
recommend Haiku (`/model haiku`)._ Say it once and carry on. The model is
the user's choice.

Run the setup from SKILL.md, then loop:

1. **Status.** Run the script. If a spending limit is armed, run its check
   too, before anything below is woken or sent ([below](#spending-limits)).
2. **Wake each repo that has work**, out of the repos in the **Repo plans** table.
   A repo the BRD doesn't list is outside this run: skip it. `after` orders
   planning only, never execution, so it never makes a repo wait. A repo whose `next.runnable` is true and
   whose session is idle or gone gets `/qoq execute <planDir> --base <branch>`
   (the branch its `feature/<slug>` started from, or its default), plus the
   run's limit flags while the limit is armed. Don't ask
   first. The user approved that plan and ran `execute`, so a question here
   just stalls every runnable repo. A resumed
   execute reconciles an `in-progress` ticket against `git log` on its own
   (`qoq`'s execute reference), so restarting a dead session is always safe.
3. **Integration.** For every master milestone with `integrationDue`, run each
   of its checks, `npm run <script>` in that check's repo, after every repo's
   working tree is clean. Pass → set the master row `delivered <YYYY-MM-DD>`
   in the BRD. That write is the only thing that unblocks the next master
   milestone. Fail → ask the user, giving the failure verbatim and which
   repo should take it. The fix goes back to that repo as a
   `qoq replan` that adds a milestone serving the same master milestone.
4. **Wait** for the next message or idle notice, then go back to 1. Before
   waiting, start one background `sleep 1800` (`run_in_background`) unless one
   is already running. It's the heartbeat for a session that hangs or dies
   without an idle notice. When it fires, a repo that ListAgents still lists as
   busy, whose plan files and `git log -1` haven't moved, and which hasn't
   messaged since the last heartbeat, gets one status `SendMessage`: a request
   for a one-line status, never a `/qoq` invocation, since a busy session would
   queue a second run behind the one it's in. Still silent at the next
   heartbeat → ask the user, naming the repo. Never restart
   a busy session yourself: it would become a second writer in that checkout.
   A session that's gone is step 2's to restart.

**Pull requests.** Each repo's `execute` opens its own stacked ones and marks
the cross-repo blocks in them; this thread opens none. A repo starts when the
milestone it waits on is delivered, not merged. A repo's `gh` install or login
question is asked once for the whole run.

**A repo in trouble.** When a repo relays an escalation or a top-rung
`blocked`, ask the user. Only the repos whose `waitingOn` names that repo's
milestone are stuck, and the other repos keep running. Say which repos are
waiting on it.

**Done.** Every master milestone is delivered → set `Feature status: complete`.
Then give one line per repo: its branch, and each delivered milestone's
**Gate evidence**, read from the repo's milestone file. List the pull requests
from the **PR** lines, in the order to merge them: a blocking repo's before the
one it blocks.

## Spending limits

`--session-limit <pct>` and `--weekly-limit <pct>`, each also as `-cc` (Claude)
or `-agy`, mean what they mean in `qoq`'s limits reference
(`${CLAUDE_SKILL_DIR}/../qoq/references/limits.md`), which owns them. None given
→ no limit, no check, no flags forwarded. The limits are for the whole account,
and this thread and every repo session draw on the same numbers. They last for
this run only: a later `/qoq-fullstack execute` without them has no limit, and
nothing is written to the BRD or `feature.json`.

**Your own check.** This thread dispatches nothing to `agy`, so it checks Claude
only. With a plain or `-cc` flag, at the start of every loop round, before you
wake or instruct anyone, run:

```bash
node ${CLAUDE_SKILL_DIR}/../qoq/scripts/usage-check.mjs <the user's limit flags>
```

Show its stdout verbatim. Exit 0 → carry on. A `claude usage unavailable` line →
say so and carry on. Exit 1 → ask, as below.

**The repos' checks.** Every `/qoq execute` you send carries the user's limit
flags, so each repo also checks before every ticket, which is how a milestone
already under way stops.

**Each question once for the whole run.** Every session reaches a limit at
nearly the same time, so the same question would arrive N times. `qoq` has
three: carry on past the Claude limit, carry on using `agy` past its limit,
continue on Claude Code only. Ask the user each once, whichever source raises it
first, and say in the question that the answer applies to every repo and to this
thread for the rest of the run. Any repo that asks the same one later gets the
user's answer, quoted as theirs. That passes their decision on. It isn't one
made here. Then:

- **Yes, past the Claude limit** → no more checks of your own, and later wakes
  and restarts carry only `agy`'s numbers, as `-agy` flags.
- **Yes, `agy` past its limit** → later ones carry only Claude's numbers, as
  `-cc` flags.
- **Yes, Claude Code only** → keep the flags. A restarted repo turns `agy` on
  from its config again and asks again; answer it from this one.
- **No, `agy` past its limit** → ask the Claude Code only question.
- **No** to either of the other two → wake nothing new and run no integration
  check. The repos stop cleanly, as `qoq` does. Leave `Feature status` at
  `in-progress` and end with: _Limit reached. Resume with `/qoq-fullstack
  execute <slug>` and the same limit flags once the window rolls over._
