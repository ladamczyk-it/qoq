# Running without the plugin

The `qoq` plugin registers the agents. A manual install (`npx skills`, a copy of
the skill) or another host registers none. Dispatch `general-purpose`, or the
host's generic subagent, for each role:

- Paste in the body of `<skill>/agents/qoq-<role>.md`, everything below its
  frontmatter, and give it this skill's absolute path like any dispatch.
- Pass the frontmatter's `model` explicitly, and for `qoq-developer` the ticket's
  tier. A generic subagent otherwise inherits the session's model.
- Tell it to invoke each skill in the frontmatter's `skills:` first. A generic
  subagent preloads nothing.
- Restate the role's prohibitions: it gets every tool, and no guard stops it. A
  reporter that can edit, or a `qoq-tester` that can touch production source,
  breaks its contract.

No subagents on this host → follow the file yourself, under the same
prohibitions.

Never copy agent files into the project.
