// The one source of periodic tool names and their packages: error text,
// positional names, wizard choices, getPackages() and the install check all
// read it.
export const PERIODIC_TOOL_PACKAGES = {
  outdated: '@ladamczyk/outdated',
  'check-engine': '@ladamczyk/check-engine',
  'check-target': '@ladamczyk/check-target',
} as const;
