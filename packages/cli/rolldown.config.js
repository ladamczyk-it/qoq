import { readFileSync } from 'fs';
import { builtinModules } from 'module';
import { defineConfig } from 'rolldown';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const sourceDir = './src';

// Knip (through qoq-knip's ./api subpath), Skillslint, Structurelint, Stylelint, JSCPD (its package's launcher for a native build), Prettier, oxfmt and ESLint are run through their JS APIs
// via runtime dynamic import() and resolve from the consumer's on-demand install
// (skillslint via its peer dependency, stylelint via the @ladamczyk/qoq-stylelint-*
// templates, jscpd via the @ladamczyk/qoq-jscpd template, prettier via the
// @ladamczyk/qoq-prettier* templates, oxfmt via the @ladamczyk/qoq-oxfmt template,
// eslint via the @ladamczyk/qoq-eslint-v9-* templates), so they must stay external
// rather than be bundled here.
// These are deliberately plain strings, which match an import specifier exactly and so
// leave *subpath* imports to be bundled. That is load-bearing, not an oversight:
// `src/index.ts` imports `@npmcli/package-json/lib/read-package` extensionless, and that
// package publishes no `exports` map, so an externalised deep path fails Node's ESM
// resolver at runtime — bundling it is what keeps `qoq` startable.
const external = [
  ...builtinModules,
  ...Object.keys(pkg.dependencies),
  ...Object.keys(pkg.peerDependencies),
  'structurelint',
  'stylelint',
  'jscpd',
  'prettier',
  'oxfmt',
  'eslint',
  '@ladamczyk/qoq-knip/api',
];

// A dynamic import of a local file makes Rolldown emit a hashed chunk, so each bundle
// stays one file: `qoq` loads the ink reporter lazily from inside `qoq.js`.
const bundle = (name, entry) => ({
  input: { [name]: `${sourceDir}/${entry}` },
  external,
  platform: 'node',
  output: [
    {
      dir: './bin',
      entryFileNames: '[name].js',
      minify: true,
      codeSplitting: false,
    },
  ],
});

// Two configs, not one `input` map: a shared input would emit a hashed chunk into bin/,
// which package.json#files doesn't ship.
export default defineConfig([bundle('qoq', 'index.ts'), bundle('tool-worker', 'tool-worker.ts')]);
