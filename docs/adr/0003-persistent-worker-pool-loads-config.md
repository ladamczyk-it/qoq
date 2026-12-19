# Workers load the qoq config themselves, once each

Tools run in a persistent `worker_threads` pool. The resolved `modulesConfig` holds ESLint flat-config plugin objects (functions), which `postMessage` can't structured-clone, so each worker resolves the config itself once, non-interactively, and the main thread posts only plain data (tool name, options, files). A worker per tool was rejected because it would load `qoq.config.*` once per tool a run, up to eleven times.
