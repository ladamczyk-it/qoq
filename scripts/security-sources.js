import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Reports when a source behind qoq-sheriff's checks changed since a person last
// reviewed it: the OWASP Top 10 (edition, categories, mapped CWE ids) and ECC's
// security-review skill. It never edits the agent, because outside text must not
// reach a security gate unreviewed.
//
//   node scripts/security-sources.js           print the differences; exit 1 when there are any
//   node scripts/security-sources.js --write   record the current sources as reviewed
//
// A failed fetch throws, so an outage is never read as "nothing changed".
const recordUrl = new URL('./security-sources.json', import.meta.url);
const TOP10 = 'repos/OWASP/Top10/contents';
const ECC = 'repos/affaan-m/ECC/contents/skills/security-review';

const get = async (url, headers = {}) => {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });

  if (!response.ok) {
    throw new Error(`${response.status} from ${url}`);
  }

  return response;
};

const list = async (path) => {
  const token = process.env.GITHUB_TOKEN;
  const response = await get(
    `https://api.github.com/${path}`,
    token ? { authorization: `Bearer ${token}` } : {}
  );

  return response.json();
};

export const parseCwes = (markdown) =>
  [...new Set(markdown.match(/CWE-\d+/g))].sort((a, b) => a.slice(4) - b.slice(4));

export const fetchSources = async (edition) => {
  const [root, pages, ecc] = await Promise.all([
    list(TOP10),
    list(`${TOP10}/${edition}/docs/en`),
    list(ECC),
  ]);
  const categories = await Promise.all(
    pages
      .filter(({ name }) => /^A\d+_.*\.md$/.test(name))
      .map(async ({ name, download_url: url }) => {
        const cwes = parseCwes(await (await get(url)).text());

        if (cwes.length === 0) {
          throw new Error(`No CWE ids in ${url}: the page format changed`);
        }

        return [name.replace(/\.md$/, ''), cwes];
      })
  );

  if (categories.length === 0) {
    throw new Error(`No category pages in the ${edition} edition: the layout changed`);
  }

  return {
    // The newest folder may be a draft; a person decides when to move to it.
    edition: root
      .map(({ name }) => name)
      .filter((name) => /^\d{4}$/.test(name))
      .sort()
      .at(-1),
    categories: Object.fromEntries(categories),
    ecc: ecc.find(({ name }) => name === 'SKILL.md')?.sha ?? 'removed',
  };
};

export const compare = (record, current) => {
  const lines = [];

  if (current.edition !== record.edition) {
    lines.push(
      `OWASP Top 10: folder ${current.edition} exists, reviewed edition is ${record.edition}`
    );
  }

  for (const [name, cwes] of Object.entries(current.categories)) {
    const known = record.categories[name];

    if (!known) {
      lines.push(`${name}: new category`);
      continue;
    }

    const added = cwes.filter((cwe) => !known.cwes.includes(cwe));
    const removed = known.cwes.filter((cwe) => !cwes.includes(cwe));

    if (added.length > 0) lines.push(`${name} (${known.status}): added ${added.join(', ')}`);
    if (removed.length > 0) lines.push(`${name} (${known.status}): removed ${removed.join(', ')}`);
  }

  for (const name of Object.keys(record.categories)) {
    if (!current.categories[name]) lines.push(`${name}: category removed`);
  }

  if (current.ecc !== record.ecc) {
    lines.push(
      'ECC security-review changed: https://github.com/affaan-m/ECC/commits/main/skills/security-review/SKILL.md'
    );
  }

  return lines;
};

const main = async () => {
  const record = JSON.parse(readFileSync(recordUrl, 'utf8'));
  const current = await fetchSources(record.edition);

  if (process.argv.includes('--write')) {
    for (const [name, cwes] of Object.entries(current.categories)) {
      record.categories[name] = {
        status: 'unreviewed',
        note: '',
        ...record.categories[name],
        cwes,
      };
    }
    for (const name of Object.keys(record.categories)) {
      if (!current.categories[name]) delete record.categories[name];
    }
    record.ecc = current.ecc;
    writeFileSync(recordUrl, `${JSON.stringify(record, null, 2)}\n`);
    console.log('Recorded. Set each `unreviewed` status by hand, then format the file.');
    return;
  }

  const lines = compare(record, current);

  console.log(
    lines.length > 0 ? lines.map((line) => `- ${line}`).join('\n') : 'Security sources unchanged.'
  );
  process.exitCode = lines.length > 0 ? 1 : 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Exit 2 tells the workflow "could not check" apart from "something changed".
  main().catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
