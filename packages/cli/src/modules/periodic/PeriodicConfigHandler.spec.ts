import { describe, it, expect } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { PeriodicConfigHandler } from './PeriodicConfigHandler.ts';

const handlerWithModules = (periodic: { every: number; tools: string[] }) =>
  new PeriodicConfigHandler({ ...structuredClone(dummyModulesConfig), modules: { periodic } }, {});

describe('PeriodicConfigHandler', () => {
  describe('getModulesFromConfig', () => {
    it('fills defaults', () => {
      const handler = new PeriodicConfigHandler(structuredClone(dummyModulesConfig), {});

      expect(handler.getModulesFromConfig().modules.periodic).toStrictEqual({
        every: 14,
        tools: [],
      });
    });

    it('maps the block', () => {
      const handler = new PeriodicConfigHandler(structuredClone(dummyModulesConfig), {
        periodic: { every: 7, tools: ['outdated'] },
      });

      expect(handler.getModulesFromConfig().modules.periodic).toStrictEqual({
        every: 7,
        tools: ['outdated'],
      });
    });
  });

  describe('getConfigFromModules', () => {
    it('omits the default period', () => {
      const handler = handlerWithModules({ every: 14, tools: ['outdated'] });

      expect(handler.getConfigFromModules().periodic).toStrictEqual({ tools: ['outdated'] });
    });

    it('omits an empty block', () => {
      const handler = handlerWithModules({ every: 14, tools: [] });

      expect(handler.getConfigFromModules()).not.toHaveProperty('periodic');
    });

    it('keeps a custom period', () => {
      const handler = handlerWithModules({ every: 30, tools: ['outdated'] });

      expect(handler.getConfigFromModules().periodic).toStrictEqual({
        every: 30,
        tools: ['outdated'],
      });
    });
  });
});
