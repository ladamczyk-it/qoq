# ESLint gets no `concurrency` option

`--concurrency` sizes qoq's own worker pool and nothing else. ESLint's own `concurrency` option is never passed, so ESLint runs single-threaded inside its worker. This drops the spec's thread-budget coordination between ESLint and its siblings, and the pool alone bounds CPU use at `max(1, physicalCores - 1)` (or `N`).
