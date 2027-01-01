// What a `learn.mjs` issue looks like: the fields of its form in
// `.github/ISSUE_TEMPLATE/`, as a body for `gh` and as a prefilled link for
// someone without it. Field ids and headings are the forms' ids and labels.

const FORMS = {
  learning: [
    ['kind', 'Kind'],
    ['source', 'Command / gate / feature'],
    ['category', 'Category'],
    ['version', 'qoq version'],
    ['incident', 'Incident'],
    ['coverage', 'Coverage'],
  ],
  bug: [
    ['version', 'Version'],
    ['runtime', 'Node.js and npm versions'],
    ['os', 'Operating system'],
    ['what-happened', 'What happened?'],
    ['repro-steps', 'Steps to reproduce'],
    ['expected-behavior', 'Expected behavior'],
    ['output', 'Command output or stack trace'],
    ['additional', 'Additional context'],
  ],
  feature: [
    ['problem', 'Problem'],
    ['solution', 'Proposed solution'],
    ['alternatives', 'Alternatives considered'],
    ['additional', 'Additional context'],
  ],
};

const formOf = (kind) => (kind === 'retro' || kind === 'unstable' ? 'learning' : kind);

export const renderBody = (kind, formParams) =>
  FORMS[formOf(kind)]
    // An unstable record has no rule to be covered by, so no Coverage heading.
    .filter(([id]) => !(kind === 'unstable' && id === 'coverage'))
    .map(([id, label]) => `### ${label}\n\n${formParams[id] || '_No response_'}`)
    .join('\n\n');

// GitHub answers a longer URL with an error page instead of the form.
const MAX_URL = 8000;
const CUT = ' [cut]';

// The longest fields are cut first, so a pasted log doesn't take the sentences
// beside it down with it. Measured encoded: `&`, `#` and newlines triple.
export const prefilledLink = (repo, kind, title, formParams) => {
  const fields = FORMS[formOf(kind)]
    .map(([id]) => [id, formParams[id]])
    .filter(([, value]) => value);
  const link = (limit) => {
    const cut = (value) => (value.length > limit ? `${value.slice(0, limit)}${CUT}` : value);
    const query = new URLSearchParams([
      ['template', `${formOf(kind)}.yml`],
      ['title', cut(title)],
      ...fields.map(([id, value]) => [id, cut(value)]),
    ]);

    return `https://github.com/${repo}/issues/new?${query}`;
  };

  let limit = MAX_URL;
  let url = link(limit);

  while (url.length >= MAX_URL) {
    limit = Math.floor(limit * 0.9);
    url = link(limit);
  }

  return url;
};
