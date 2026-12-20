import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, test } from 'vitest';

import config from './index.ts';

const oxfmtBin = join(dirname(require.resolve('oxfmt/package.json')), 'bin', 'oxfmt');

const packageDir = join(__dirname, '..');

let projectDir: string | undefined;

const esmConfigFile = "import config from '@ladamczyk/qoq-oxfmt';\n\nexport default config;\n";

// A temp project that has this package installed and an oxfmt config importing it.
const createProject = (
  packageJson = '{ "type": "module" }',
  configFile = esmConfigFile
): string => {
  const dir = mkdtempSync(join(tmpdir(), 'qoq-oxfmt-'));

  mkdirSync(join(dir, 'node_modules', '@ladamczyk'), { recursive: true });
  symlinkSync(packageDir, join(dir, 'node_modules', '@ladamczyk', 'qoq-oxfmt'), 'dir');
  writeFileSync(join(dir, 'package.json'), packageJson);
  writeFileSync(join(dir, 'oxfmt.config.ts'), configFile);

  return dir;
};

// Node refuses `import` syntax in a .ts file of an explicitly CommonJS package.
const commonJsConfigFile =
  "const config = require('@ladamczyk/qoq-oxfmt');\n\nmodule.exports = config;\n";

const write = (file: string): string => {
  execFileSync(process.execPath, [oxfmtBin, '--write', file], { cwd: projectDir, stdio: 'pipe' });

  return readFileSync(join(projectDir!, file), 'utf8');
};

afterEach(() => {
  if (projectDir) {
    rmSync(projectDir, { recursive: true, force: true });
    projectDir = undefined;
  }
});

describe('package', () => {
  test('publishes built lib files and no specs', () => {
    const output = execFileSync('npm', ['pack', '--dry-run', '--json'], {
      cwd: packageDir,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    const [entry] = Object.values(
      JSON.parse(output) as Record<string, { files: { path: string }[] }>
    );
    expect(entry).toBeDefined();
    const packed = (entry as { files: { path: string }[] }).files.map(({ path }) => path);

    expect(packed).toContain('lib/index.mjs');
    expect(packed).toContain('lib/index.cjs');
    expect(packed).toContain('lib/src/index.d.ts');
    expect(packed.filter((path) => /\.spec\.[jt]s$/.test(path))).toStrictEqual([]);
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
