import { IModulesConfig } from './types.ts';

// Every template is named `<engine>-<js|ts>[-<framework or runner>…]`.
export const configUsesTs = (modules: IModulesConfig['modules']): boolean =>
  (modules.lint?.configs ?? []).some(({ template }) => /-ts(?:-|$)/.test(template ?? ''));

export const configUsesReact = (modules: IModulesConfig['modules']): boolean =>
  (modules.lint?.configs ?? []).some(({ template }) => template?.endsWith('-react'));

export const getFilesExtensions = (modules: IModulesConfig['modules']): string[] => {
  if (configUsesTs(modules) && configUsesReact(modules)) {
    return ['js', 'jsx', 'ts', 'tsx'];
  }

  if (configUsesTs(modules)) {
    return ['ts'];
  }

  if (configUsesReact(modules)) {
    return ['js', 'jsx'];
  }

  return ['js'];
};
