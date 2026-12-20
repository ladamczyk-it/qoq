import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, test } from 'vitest';

import config from './config.cjs';

const oxfmtBin = join(
  dirname(createRequire(import.meta.url).resolve('oxfmt/package.json')),
  'bin',
  'oxfmt'
);

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..');

let projectDir;

const esmConfigFile = "import config from '@ladamczyk/qoq-oxfmt';\n\nexport default config;\n";

// A temp project that has this package installed and an oxfmt config importing it.
const createProject = (packageJson = '{ "type": "module" }', configFile = esmConfigFile) => {
  const projectDir = mkdtempSync(join(tmpdir(), 'qoq-oxfmt-'));

  mkdirSync(join(projectDir, 'node_modules', '@ladamczyk'), { recursive: true });
  symlinkSync(packageDir, join(projectDir, 'node_modules', '@ladamczyk', 'qoq-oxfmt'), 'dir');
  writeFileSync(join(projectDir, 'package.json'), packageJson);
  writeFileSync(join(projectDir, 'oxfmt.config.ts'), configFile);

  return projectDir;
};

// Node refuses `import` syntax in a .ts file of an explicitly CommonJS package.
const commonJsConfigFile =
  "const config = require('@ladamczyk/qoq-oxfmt');\n\nmodule.exports = config;\n";

const write = (file) => {
  execFileSync(process.execPath, [oxfmtBin, '--write', file], { cwd: projectDir, stdio: 'pipe' });

  return readFileSync(join(projectDir, file), 'utf8');
};

afterEach(() => {
  if (projectDir) {
    rmSync(projectDir, { recursive: true, force: true });
    projectDir = undefined;
  }
});

describe('package', () => {
  test('publishes no specs', () => {
    const output = execFileSync('npm', ['pack', '--dry-run', '--json'], {
      cwd: packageDir,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    const packed = Object.values(JSON.parse(output))[0].files.map(({ path }) => path);

    expect(packed).toContain('src/config.cjs');
    expect(packed.filter((path) => /\.spec\.js$/.test(path))).toStrictEqual([]);
  });
});

describe('config', () => {
  test('exposes the expected oxfmt options', () => {
    expect(config).toStrictEqual({
      trailingComma: 'es5',
      printWidth: 100,
      singleQuote: true,
      sortPackageJson: false,
      sortImports: false,
    });
  });

  test.each([
    ['an ESM', 'module', esmConfigFile],
    ['a CommonJS', 'commonjs', commonJsConfigFile],
  ])('is applied by oxfmt in %s project', (_, type, configFile) => {
    projectDir = createProject(JSON.stringify({ type }), configFile);
    writeFileSync(join(projectDir, 'source.ts'), 'const value = "x";\n');

    expect(write('source.ts')).toBe("const value = 'x';\n");
  });

  test('keeps the key order of package.json', () => {
    const unsorted = '{\n  "version": "1.0.0",\n  "type": "module",\n  "name": "demo"\n}\n';

    projectDir = createProject(unsorted);

    expect(write('package.json')).toBe(unsorted);
  });
});
