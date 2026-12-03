// Run by `npm run release`: copies package.json's version into src/version.ts.
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

writeFileSync('src/version.ts', `export const VERSION = '${version}';\n`);
