# Unfixed findings → GitHub issues

Plan files are dropped once a plan is delivered, so a finding left only there is
lost. `execute` and `sheriff` file it, **without asking**.

## What gets filed

A finding the run leaves unfixed and the user neither accepted nor dropped:

- a starting finding the user carried on past
- a `sheriff` or `review` finding deferred to a ticket
- an advisory the end-of-run walkthrough leaves open
- a standalone path or range `sheriff` finding the user doesn't remediate
- a problem outside the plan the user said to carry on past

A pull request link run files nothing: its comments are the record, and the
repository may not be the user's.

**Proven only.** Each needs a file, a line and how it was observed. Without all
three it isn't filed; it stays where it is recorded today.

## Filing

1. `gh repo view --json nameWithOwner,isPrivate,hasIssuesEnabled`. No `gh`, not a
   GitHub repository or issues off → record as today and tell the user why. A
   plan imported from Jira, Linear or Trello files on GitHub too.
2. A security finding on a public repository → [Security](#security-on-a-public-repository)
   instead.
3. One issue per root cause. Search first, always:
   `gh issue list --state open --search "<file or symbol>" --json number,title,body`.
   An open issue with the same cause → link it, and add no comment.
4. Type it **bug** or **requirement**; a requirement is an enhancement. Follow
   the repository's `.github/ISSUE_TEMPLATE/`: its title prefix, its labels, and
   one `###` heading per field (`gh` can't fill a form, so the body carries it).
   Leave agreement checkboxes unticked. No templates → use
   [bug.yml](../assets/issue-templates/bug.yml) or
   [feature.yml](../assets/issue-templates/feature.yml) the same way, labelled
   `bug` or `enhancement`; write `unknown` in a field nothing answers, and offer
   once, in the final message, to add both to `.github/ISSUE_TEMPLATE/`. File,
   line and how it was observed go in either type.
5. `gh issue create --title <t> --label <l> --body-file <scratch file>`. A
   required field nothing answers, or a create GitHub rejects → ask the user how
   this repository wants it, and use the answer for the rest of the run.

## Security on a public repository

A security finding here is any `sheriff` finding, or anything else exploitable.
**Never `gh issue create`, and no details in any file that could be committed.**
Every plan line and ticket about it reads `S<n> — waiting for a private report`;
a deferred ticket says to ask the user for that report.

Read `SECURITY.md` (`.github/`, root or `docs/`) and follow it: a private GitHub
advisory → file one; an email address → put the report in chat for the user to
send. No policy, or one that is unclear → ask. A private repository files a
normal bug.

## Nobody to ask

File bugs and requirements. Hold every security finding for the user. Anything
that needs an answer stays recorded as today.

## Recording the number

- Put `#<n>` beside the finding wherever the plan or sign-off names it:
  `deferred to Ticket 2.R1 #12`, `open advisory #13`.
- A deferred ticket's commit body carries `Closes #<n>`.
- No plan → list the numbers in the final message.
