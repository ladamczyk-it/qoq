// Compares every enabled rule across packages/eslint-v9-* against the installed
// oxlint's native rules (`oxlint --rules --format json`) and each
// packages/oxlint-*/parity.json, flagging drift after any oxlint bump.
//
// Usage: npm run oxlint:parity
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ESLint } from 'eslint';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const PACKAGES_DIR = join(ROOT, 'packages');

const getInstalledOxlint = () => {
  const pkgJsonPath = require.resolve('oxlint/package.json');
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  const binPath = join(dirname(pkgJsonPath), pkg.bin.oxlint);
  const raw = execFileSync(process.execPath, [binPath, '--rules', '--format', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const rulesMeta = JSON.parse(raw);
  return {
    version: pkg.version,
    nativeRules: new Set(rulesMeta.map((r) => `${r.scope}/${r.value}`)),
  };
};

const collectEslintEnabledRules = async () => {
  const pkgs = readdirSync(PACKAGES_DIR)
    .filter((d) => d.startsWith('eslint-v9-'))
    .sort();
  const enabled = new Set();

  for (const pkg of pkgs) {
    const entry = resolve(PACKAGES_DIR, pkg, 'lib/index.mjs');
    if (!existsSync(entry)) {
      throw new Error(`Missing built ${entry}. Run "npm run build" first.`);
    }
    const mod = await import(pathToFileURL(entry).href);
    for (const variant of Object.keys(mod.configs)) {
      const cfg = mod.configs[variant].map((c) => ({ ...c, files: ['**/*.{js,jsx,ts,tsx}'] }));
      const isTs = pkg.includes('-ts');
      const isReact = pkg.includes('-react');
      const ext = isTs ? (isReact ? 'tsx' : 'ts') : isReact ? 'jsx' : 'js';
      const eslint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: cfg,
        cwd: resolve(PACKAGES_DIR, pkg),
      });
      const calc = await eslint.calculateConfigForFile(
        resolve(PACKAGES_DIR, pkg, `src/__probe__.${ext}`)
      );
      for (const [name, val] of Object.entries(calc.rules ?? {})) {
        const sev = Array.isArray(val) ? val[0] : val;
        if (sev !== 0 && sev !== 'off') {
          enabled.add(name);
        }
      }
    }
  }

  return enabled;
};

const loadOxlintPackages = async () => {
  const dirs = readdirSync(PACKAGES_DIR)
    .filter((d) => d.startsWith('oxlint-'))
    .sort();
  const items = [];

  for (const dir of dirs) {
    const parityPath = resolve(PACKAGES_DIR, dir, 'parity.json');
    const entry = resolve(PACKAGES_DIR, dir, 'lib/index.mjs');
    if (!existsSync(parityPath) || !existsSync(entry)) {
      throw new Error(`Missing ${parityPath} or ${entry}. Run "npm run build" first.`);
    }
    const parity = JSON.parse(readFileSync(parityPath, 'utf8'));
    const mod = await import(pathToFileURL(entry).href);
    items.push({
      dir,
      parity,
      rules: mod.rules ?? {},
      testLayer: mod.testLayer,
      strictLayer: mod.strictLayer,
    });
  }

  return items;
};

const main = async () => {
  const { version, nativeRules } = getInstalledOxlint();
  const eslintRules = await collectEslintEnabledRules();
  const oxlintPkgs = await loadOxlintPackages();

  const errors = [];
  const mappedByEslint = new Map();
  const omittedByEslint = new Map();
  const enabledOxRules = new Set();
  const jsPluginPrefixes = new Set();

  for (const { dir, parity } of oxlintPkgs) {
    if (parity.analyzedOxlintVersion !== version) {
      errors.push(
        `[version-drift] packages/${dir}/parity.json analyzed ${parity.analyzedOxlintVersion}, installed oxlint is ${version}`
      );
    }

    for (const m of parity.mapped ?? []) {
      mappedByEslint.set(m.eslint, m.oxlint);
    }
    for (const o of parity.omitted ?? []) {
      omittedByEslint.set(o.eslint, o.reason);
      const [prefix, name] = o.eslint.includes('/') ? o.eslint.split('/') : ['eslint', o.eslint];
      const candidate =
        prefix === 'import-x'
          ? `import/${name}`
          : prefix === '@typescript-eslint'
            ? `typescript/${name}`
            : `${prefix}/${name}`;
      if (nativeRules.has(candidate)) {
        errors.push(
          `[newly-native] packages/${dir}: "${o.eslint}" is omitted, but oxlint@${version} now ships "${candidate}" natively`
        );
      }
    }
    for (const plugin of parity.jsPlugins ?? []) {
      jsPluginPrefixes.add(plugin.replace(/^eslint-plugin-/, ''));
    }
  }

  for (const { dir, rules, testLayer, strictLayer } of oxlintPkgs) {
    for (const layer of [{ rules }, testLayer, strictLayer]) {
      for (const r of Object.keys(layer?.rules ?? {})) {
        enabledOxRules.add(r);
        const [scope] = r.split('/');
        if (!jsPluginPrefixes.has(scope) && !nativeRules.has(r)) {
          errors.push(
            `[missing-rule] packages/${dir}: rule "${r}" is not in oxlint@${version} native rules or declared jsPlugins`
          );
        }
      }
    }
  }

  for (const r of [...eslintRules].sort()) {
    const [scope, name] = r.includes('/') ? r.split('/') : ['eslint', r];
    if (mappedByEslint.has(r) || omittedByEslint.has(r) || jsPluginPrefixes.has(scope)) {
      continue;
    }
    const candidate = r.includes('/') ? r : `eslint/${r}`;
    if (enabledOxRules.has(candidate)) {
      continue;
    }
    if (r === 'no-restricted-imports' && enabledOxRules.has('eslint/no-restricted-imports')) {
      continue;
    }
    // Check direct same-name native rule (e.g. jest/*, vitest/*)
    if (enabledOxRules.has(`${scope}/${name}`)) {
      continue;
    }
    errors.push(
      `[unclassified] ESLint rule "${r}" is not mapped, jsPlugin-covered, or omitted in any packages/oxlint-* parity.json`
    );
  }

  if (errors.length > 0) {
    process.stderr.write(
      `Oxlint parity check found ${errors.length} issue(s) (oxlint@${version}):\n`
    );
    for (const err of errors) {
      process.stderr.write(`  - ${err}\n`);
    }
    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `Oxlint parity OK (oxlint@${version}): ${eslintRules.size} ESLint rules accounted for across ${oxlintPkgs.length} packages.\n`
  );
};

await main();
