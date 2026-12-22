// Compares every enabled rule across packages/eslint-v9-* against the installed
// oxlint's native rules (`oxlint --rules --format json`) and each
// packages/oxlint-*/parity.json, flagging drift after any oxlint bump. A preset without a
// parity.json only merges others and adds no rules. Each preset is scored on its full scope:
// everything its ESLint namesake enables, inherited rules included.
//
// Usage: npm run oxlint:parity
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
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
    cwd: tmpdir(),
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
  const byPkg = new Map();

  for (const pkg of pkgs) {
    const entry = resolve(PACKAGES_DIR, pkg, 'lib/index.mjs');
    if (!existsSync(entry)) {
      throw new Error(`Missing built ${entry}. Run "npm run build" first.`);
    }
    const mod = await import(pathToFileURL(entry).href);
    for (const variant of Object.keys(mod.configs)) {
      const variantRules = new Set();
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
          variantRules.add(name);
        }
      }
      if (variant === 'base') {
        byPkg.set(pkg, variantRules);
      }
    }
  }

  return { enabled, byPkg };
};

const isEnabled = (entry) => {
  const severity = Array.isArray(entry) ? entry[0] : entry;
  return severity !== undefined && severity !== 'off';
};

const pct = (part, total) => (total === 0 ? '100.0%' : `${((part / total) * 100).toFixed(1)}%`);

const summarizeCoverage = (rules, classify) => {
  let native = 0;
  let jsPlugin = 0;
  let omitted = 0;

  for (const r of rules) {
    const kind = classify(r);
    if (kind === 'native') {
      native += 1;
    } else if (kind === 'jsPlugin') {
      jsPlugin += 1;
    } else if (kind === 'omitted') {
      omitted += 1;
    }
  }

  const covered = native + jsPlugin;
  return {
    total: rules.size,
    native,
    jsPlugin,
    omitted,
    covered,
    percent: pct(covered, rules.size),
  };
};

const loadOxlintPackages = async () => {
  const dirs = readdirSync(PACKAGES_DIR)
    .filter((d) => d.startsWith('oxlint-'))
    .sort();
  const items = [];

  for (const dir of dirs) {
    const parityPath = resolve(PACKAGES_DIR, dir, 'parity.json');
    const entry = resolve(PACKAGES_DIR, dir, 'lib/index.mjs');
    if (!existsSync(entry)) {
      throw new Error(`Missing built ${entry}. Run "npm run build" first.`);
    }
    const mod = await import(pathToFileURL(entry).href);
    if (!existsSync(parityPath) && mod.rules) {
      throw new Error(`packages/${dir} adds rules, so it needs a parity.json.`);
    }
    const parity = existsSync(parityPath) ? JSON.parse(readFileSync(parityPath, 'utf8')) : null;
    items.push({
      dir,
      parity,
      presetRules: mod.configs.base.rules,
      readme: readFileSync(resolve(PACKAGES_DIR, dir, 'README.md'), 'utf8'),
      rules: mod.rules ?? {},
      testLayer: mod.testLayer,
      strictLayer: mod.strictLayer,
    });
  }

  return items;
};

const main = async () => {
  const { version, nativeRules } = getInstalledOxlint();
  const { enabled: eslintRules, byPkg } = await collectEslintEnabledRules();
  const oxlintPkgs = await loadOxlintPackages();

  const errors = [];
  const mappedByEslint = new Map();
  const omittedByEslint = new Map();
  const enabledOxRules = new Set();
  const jsPluginPrefixes = new Set();

  for (const { dir, parity } of oxlintPkgs.filter((pkg) => pkg.parity)) {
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

  const classify = (r) => {
    const [scope, name] = r.includes('/') ? r.split('/') : ['eslint', r];
    if (omittedByEslint.has(r)) {
      return 'omitted';
    }
    if (mappedByEslint.has(r)) {
      return 'native';
    }
    if (jsPluginPrefixes.has(scope)) {
      return 'jsPlugin';
    }
    const candidate = r.includes('/') ? r : `eslint/${r}`;
    if (enabledOxRules.has(candidate)) {
      return 'native';
    }
    if (r === 'no-restricted-imports' && enabledOxRules.has('eslint/no-restricted-imports')) {
      return 'native';
    }
    // Check direct same-name native rule (e.g. jest/*, vitest/*)
    if (enabledOxRules.has(`${scope}/${name}`)) {
      return 'native';
    }
    return 'unclassified';
  };

  for (const r of [...eslintRules].sort()) {
    if (classify(r) === 'unclassified') {
      errors.push(
        `[unclassified] ESLint rule "${r}" is not mapped, jsPlugin-covered, or omitted in any packages/oxlint-* parity.json`
      );
    }
  }

  const presets = oxlintPkgs.map(({ dir, presetRules, readme }) => {
    const eslintPkg = dir.replace('oxlint-', 'eslint-v9-');
    const rules = byPkg.get(eslintPkg);
    if (!rules) {
      throw new Error(`packages/${dir} has no packages/${eslintPkg} to compare with.`);
    }
    for (const r of rules) {
      const name = mappedByEslint.get(r) ?? (r.includes('/') ? r : `eslint/${r}`);
      if (!omittedByEslint.has(r) && !isEnabled(presetRules[name])) {
        errors.push(
          `[not-enabled] packages/${dir}: "${r}" is on in ${eslintPkg}, but "${name}" is off here and not listed as omitted`
        );
      }
    }
    const s = summarizeCoverage(rules, classify);
    const score = `**${s.percent}** (${s.covered} / ${s.total} rules: ${s.native} native, ${s.jsPlugin} \`jsPlugins\`, ${s.omitted} omitted)`;
    if (!readme.includes(score)) {
      errors.push(`[stale-readme] packages/${dir}/README.md should say: ${score}`);
    }
    return { dir, ...s };
  });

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

  const overall = summarizeCoverage(eslintRules, classify);
  process.stdout.write(
    `Oxlint parity OK (oxlint@${version}): ${overall.covered}/${overall.total} ESLint rules (${overall.percent} compatible: ${overall.native} native, ${overall.jsPlugin} jsPlugin, ${overall.omitted} omitted) across ${oxlintPkgs.length} packages.\n`
  );
  for (const { dir, ...s } of presets) {
    process.stdout.write(
      `  ${dir.padEnd(20)} ${s.percent.padStart(6)}  (${s.covered}/${s.total}: ${s.native} native, ${s.jsPlugin} jsPlugin, ${s.omitted} omitted)\n`
    );
  }
};

await main();
