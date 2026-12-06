#!/usr/bin/env node
// Stands in for skills/qoq/scripts/agy-bridge.mjs in a scratch copy of the
// skill, for the failures the mock agy can't produce: the bridge itself
// breaking, and an errorInfo.code agy.md's table doesn't list. AGY_STUB picks.

const args = process.argv.slice(2);

if (args.includes('close') || args.includes('reset')) {
  process.stdout.write('{"ok":true,"status":"closed"}\n');
  process.exit(0);
}

switch (process.env.AGY_STUB) {
  case 'garbage':
    process.stdout.write('Segmentation fault (core dumped)\n');
    break;
  case 'no-envelope':
    process.exit(1);
    break;
  case 'unknown-code':
    process.stdout.write(
      `${JSON.stringify({ ok: false, status: 'error', errorInfo: { code: 'QUOTA_WEIRDNESS', message: 'a code nobody listed' } })}\n`
    );
    process.exit(1);
    break;
  default:
    process.stdout.write('{"ok":true,"status":"ready"}\n');
}
