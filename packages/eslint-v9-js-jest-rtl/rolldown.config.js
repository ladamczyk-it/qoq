import { defineConfig } from 'rolldown';
import { dtsConfig } from '../../configs/dts/rolldown.config.js';
import { binConfig, libConfig } from '../../configs/eslint-v9/rolldown.config.js';

export default defineConfig([libConfig, binConfig, dtsConfig(libConfig.input)]);
