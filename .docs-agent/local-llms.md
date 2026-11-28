qoq is the hub: skip the '- [qoq](https://qoq.adamczyk.ovh/)' line. Instead, after '## Docs', keep an '## Included tools' section with exactly one line per sibling tool qoq runs, in the form '- [<Tool>](https://<tool>.adamczyk.ovh/): <what qoq uses it for>. llms.txt: https://<tool>.adamczyk.ovh/llms.txt', worded from website/docs/configuration.md. Link each tool's site root, never https://adamczyk.ovh/docs/<tool>, which only redirects:

- Outdated: the advisory dependency check of qoq --check, throttled by npm.checkOutdatedEvery and skipped with --skip-npm; qoq npm --json writes its JSON report for the /qoq bump skill.
- Structurelint: optional blocking check of file and folder structure, enabled by a structurelint block in qoq.config.js.
- Skillslint: optional linting and 0-100 scoring of Agent Skills (SKILL.md), enabled by a skillslint block.
- Justify-disable: optional check that every eslint-disable and stylelint-disable carries a written @todo reason, enabled by justifyDisable.severity warn or error.

Before '## Docs', keep a '## Product pages' section with exactly one line per page under website/src/pages (every .tsx file not prefixed with '_'), in the form '- [<title>](https://qoq.adamczyk.ovh<route>): <one-line summary>', where the title is that page's PageMetadata title and the summary is worded from its PageMetadata description (index.tsx is https://qoq.adamczyk.ovh/). Describe each page by what qoq adds, never by what Claude Code can't do. Never drop this section on a rewrite; shorten other lines first to stay under 8 KB.
