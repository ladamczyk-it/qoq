# Removed comments

The rules for names and comments are the project's `.claude/rules/`. This file
holds what a run adds when a change removes or rewrites a comment that was there
before it. Comments your own change wrote are yours to edit freely.

**Every removal is recorded with its text.** Quote the comment verbatim with its
location and the reason (`src/auth/token.ts:42 "…" — now carried by
isExpiredAtExactMillisecond()`) wherever the change is reported. When the change
is committed, put that quote in the commit body, so git history keeps the text
the code no longer holds.

**Nobody watching, nothing removed.** Under `--decisions auto` a pre-existing
comment is never removed, whatever the reason. The removal comes back as an
advisory for a person to decide.
