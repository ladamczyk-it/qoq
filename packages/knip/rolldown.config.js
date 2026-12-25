import { readFileSync } from 'fs';
import { builtinModules } from 'module';
import { defineConfig } from 'rolldown';
import { dtsConfig } from '../../configs/dts/rolldown.config.js';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const sourceDir = './src';
const external = [...builtinModules, ...Object.keys(pkg.dependencies)];

export default defineConfig([
  {
    input: {
      index: `${sourceDir}/index.ts`,
      knipConfig: `${sourceDir}/knipConfig.ts`,
    },
    external,
    output: [
      {
        dir: './lib',
        format: 'esm',
        entryFileNames: '[name].mjs',
      },
      {
        dir: './lib',
        format: 'cjs',
        entryFileNames: '[name].cjs',
      },
    ],
  },
  {
    input: { api: `${sourceDir}/api.ts` },
    external: [...external, 'knip/session'],
    output: { dir: './lib', format: 'esm', entryFileNames: '[name].mjs' },
  },
  dtsConfig({ index: './src/index.ts', knipConfig: './src/knipConfig.ts', api: './src/api.ts' }),
]);
