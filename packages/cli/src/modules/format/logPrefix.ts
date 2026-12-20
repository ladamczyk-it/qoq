import c from 'picocolors';

// Prettier's logger prefixes warn/error lines with a coloured `[warn]`/`[error]`.
export const logPrefix = (level: 'warn' | 'error'): string =>
  `[${(level === 'warn' ? c.yellow : c.red)(level)}]`;
