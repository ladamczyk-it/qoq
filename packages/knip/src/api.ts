import * as knip from 'knip';

import type { MainOptions, Results } from 'knip/session';

export { createOptions } from 'knip/session';
export type { Issue, Issues, IssueType, MainOptions, Results, Rules } from 'knip/session';

// knip's exports map points "." types at dist/types.d.ts, which declares no `main`;
// the runtime export exists, its declaration (dist/index.d.ts) is unreachable through the map.
export const { main } = knip as unknown as { main: (options: MainOptions) => Promise<Results> };
