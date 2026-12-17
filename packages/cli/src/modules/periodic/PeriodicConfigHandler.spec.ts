// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import prompts from 'prompts';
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

  describe('getPrompts', () => {
    const answeredHandler = async (answers: unknown[]) => {
      const modulesConfig = { ...structuredClone(dummyModulesConfig), modules: {} };
      const handler = new PeriodicConfigHandler(modulesConfig, {});

      prompts.inject(answers);
      await handler.getPrompts();

      return { handler, modulesConfig };
    };

    it('stores picked tools without the default period', async () => {
      const { handler, modulesConfig } = await answeredHandler([['check-engine'], 14]);

      expect(modulesConfig.modules).toStrictEqual({
        periodic: { every: 14, tools: ['check-engine'] },
      });
      expect(handler.getConfigFromModules().periodic).toStrictEqual({ tools: ['check-engine'] });
    });

    it('keeps a custom period', async () => {
      const { handler } = await answeredHandler([['outdated', 'check-target'], 30]);

      expect(handler.getConfigFromModules().periodic).toStrictEqual({
        every: 30,
        tools: ['outdated', 'check-target'],
      });
    });

    it('skips the period when nothing is picked', async () => {
      const { handler, modulesConfig } = await answeredHandler([[], 99]);

      expect(modulesConfig.modules).toStrictEqual({ periodic: { every: 14, tools: [] } });
      expect(handler.getConfigFromModules()).not.toHaveProperty('periodic');
      // The 99 is still queued, so no period was asked; this also drains it for the next test.
      await expect(
        prompts.prompt({ type: 'number', name: 'unasked', message: '' })
      ).resolves.toStrictEqual({ unasked: 99 });
    });

    it('installs only the optional periodic packages', async () => {
      const { handler } = await answeredHandler([['outdated', 'check-engine', 'check-target'], 14]);

      expect(handler.getPackages()).toStrictEqual([
        '@ladamczyk/check-engine',
        '@ladamczyk/check-target',
      ]);
    });

    it('installs nothing when nothing is picked', async () => {
      const { handler } = await answeredHandler([[]]);

      expect(handler.getPackages()).toStrictEqual([]);
    });

    it('falls back to the default period when its prompt is cancelled', async () => {
      const { modulesConfig } = await answeredHandler([['outdated'], new Error('cancelled')]);

      expect(modulesConfig.modules).toStrictEqual({
        periodic: { every: 14, tools: ['outdated'] },
      });
    });
  });
});
