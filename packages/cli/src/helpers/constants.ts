import { resolveCwdPath } from '@ladamczyk/qoq-utils';

export const PACKAGE_JSON_PATH = resolveCwdPath('/package.json');
// Everything qoq writes into a project; no tool it runs may scan it.
export const QOQ_DIR = '.qoq';
export const GITIGNORE_FILE_PATH = resolveCwdPath('/.gitignore');
export const DEFAULT_SRC = './src';
