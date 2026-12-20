import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const esmConfigFile =
  "import config from '@ladamczyk/qoq-oxfmt';\n\nexport default config;\n";

// A temp project that has this package installed and an oxfmt config importing it.
export const createProject = (packageJson = '{ "type": "module" }', configFile = esmConfigFile) => {
  const projectDir = mkdtempSync(join(tmpdir(), 'qoq-oxfmt-'));

  mkdirSync(join(projectDir, 'node_modules', '@ladamczyk'), { recursive: true });
  symlinkSync(packageDir, join(projectDir, 'node_modules', '@ladamczyk', 'qoq-oxfmt'), 'dir');
  writeFileSync(join(projectDir, 'package.json'), packageJson);
  writeFileSync(join(projectDir, 'oxfmt.config.ts'), configFile);

  return projectDir;
};
