import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Copies qoq's own issue templates into the skill, as the default for a project
// that has none. What only makes sense in this repo is dropped on the way.
// Run by semantic-release (prepare step), see release.config.js.
const TEMPLATES = { 'bug.yml': 'bug', 'feature.yml': 'enhancement' };
const target = new URL('../skills/qoq/assets/issue-templates/', import.meta.url);

mkdirSync(target, { recursive: true });

for (const [file, label] of Object.entries(TEMPLATES)) {
  const source = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${file}`, import.meta.url), 'utf8')
    // the "I agree to Contributing Guidelines" block, which links to this repo
    .replace(/^ {2}- type: checkboxes\n {4}id: terms\n(?: {4}.*\n)*/m, '')
    .replace('[package-name]', '')
    .replace(/^labels: .*$/m, `labels: ['${label}']`);

  writeFileSync(new URL(file, target), source);
}
