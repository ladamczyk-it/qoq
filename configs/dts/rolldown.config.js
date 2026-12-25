import { dts } from 'rolldown-plugin-dts';

// One declaration file per public entry. Every bare specifier stays an import, as
// `tsc` would leave it, so no dependency's types get copied into ours.
export const dtsConfig = (input) => ({
  input,
  external: [/^[^./]/],
  plugins: [dts({ dtsOnly: true })],
  output: { dir: './lib' },
});
