export interface IPlaybackLine {
  scope: string; // the bracketed prefix: 'M1 · T1.1', 'M1 gate', or a repo name
  text: string; // the source Log line, trimmed, verbatim otherwise
  verdict?: 'pass' | 'fail';
}
export interface IPlaybackCapture {
  capturedOn: string; // YYYY-MM-DD the run happened
  qoqVersion: string; // qoq version at capture time — a historical literal, never asserted equal to root package.json (the release rewrites that)
  source: string; // which plan / Logs it was transcribed from, in words
  lines: readonly IPlaybackLine[];
}
