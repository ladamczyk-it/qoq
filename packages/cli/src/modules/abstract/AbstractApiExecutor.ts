import { AbstractExecutor } from './AbstractExecutor.ts';

// Base for tools that implement execute() themselves, so there are no CLI args. Most call the
// tool's JS API (ESLint, Prettier, oxfmt, Stylelint, Skillslint, Knip, outdated). JSCPD's API is
// its package's own launcher for a native build, which builds its args inside execute(). `--json`
// report writing is shared by every executor, so it lives on AbstractExecutor.
export abstract class AbstractApiExecutor<TContext = void> extends AbstractExecutor<TContext> {
  protected getCommandArgs(): string[] {
    return [];
  }
}
