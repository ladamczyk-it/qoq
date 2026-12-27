// Files one of agy-transcripts/*.jsonl as a conversation's log, the way agy does.
// They have the steps of real agy 1.6 transcripts with every private value
// replaced: `inserted` and `read` are the two ways it loads a skill, the others
// are `read` with that step taken out or failed.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtureFile = (name) =>
  fileURLToPath(new URL(`./agy-transcripts/${name}.jsonl`, import.meta.url));

export const fileTranscript = ({
  fixture,
  brain,
  conversationId,
  prompt,
  skillDir,
  edit = (steps) => steps,
}) => {
  const skillFile = join(skillDir, 'SKILL.md');
  const text = readFileSync(skillFile, 'utf8');
  const values = {
    PROMPT: prompt,
    SKILL: basename(skillDir),
    SKILL_FILE: skillFile,
    SKILL_TEXT: text,
    SKILL_BODY: text.replace(/^---\n[\s\S]*?\n---\n/, ''),
  };
  const steps = readFileSync(fixtureFile(fixture), 'utf8')
    .trim()
    .split('\n')
    .map((line) =>
      JSON.parse(line, (_key, value) =>
        typeof value === 'string'
          ? value.replaceAll(/{{(\w+)}}/g, (_all, key) => values[key])
          : value
      )
    );
  const logs = join(brain, conversationId, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(
    join(logs, 'transcript_full.jsonl'),
    `${edit(steps)
      .map((step) => JSON.stringify(step))
      .join('\n')}\n`
  );
};
