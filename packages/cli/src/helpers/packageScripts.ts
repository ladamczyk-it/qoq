import { existsSync, readFileSync, writeFileSync } from 'fs';

const SCRIPTS = { 'qoq:check': 'qoq --check', 'qoq:fix': 'qoq --fix' };

/** Adds the scripts that are missing; a script the project already has stays as it is. */
export const addQoqScripts = (path: string): void => {
  if (!existsSync(path)) {
    return;
  }

  const source = readFileSync(path, 'utf8');
  const json = JSON.parse(source) as { scripts?: Record<string, string> };
  const scripts = { ...SCRIPTS, ...json.scripts };

  if (Object.keys(scripts).length === Object.keys(json.scripts ?? {}).length) {
    return;
  }

  const indent = /^[ \t]+/m.exec(source)?.[0] ?? '  ';

  writeFileSync(path, `${JSON.stringify({ ...json, scripts }, null, indent)}\n`);
};
