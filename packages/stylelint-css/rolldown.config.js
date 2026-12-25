import { readFileSync } from 'fs';
import { builtinModules } from 'module';
import { defineConfig } from 'rolldown';
import { dtsConfig } from '../../configs/dts/rolldown.config.js';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const sourceDir = './src';
const external = [...builtinModules, ...Object.keys(pkg.dependencies)];

const input = { index: `${sourceDir}/index.ts` };

export default defineConfig([
  {
    input,
    external,
    output: { dir: './lib', format: 'esm', entryFileNames: '[name].mjs' },
  },
  {
    input,
    // ESM-only package with no `require` export, so the CommonJS build has to inline it.
    external: external.filter((name) => name !== 'stylelint-config-clean-order'),
    // Only the property groups are wanted, not the config clean-order builds with stylelint-order.
    treeshake: { manualPureFunctions: ['getConfig'], moduleSideEffects: false },
    output: { dir: './lib', format: 'cjs', entryFileNames: '[name].cjs' },
  },
  dtsConfig({ index: './src/index.ts' }),
]);
