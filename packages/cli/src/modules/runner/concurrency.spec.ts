import os from 'os';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { getPhysicalCoreCount, parseConcurrencyOption, resolvePoolSize } from './concurrency.ts';

describe('concurrency', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should parse the accepted values', () => {
    expect(parseConcurrencyOption(undefined)).toBe('auto');
    expect(parseConcurrencyOption('auto')).toBe('auto');
    expect(parseConcurrencyOption('off')).toBe('off');
    expect(parseConcurrencyOption(1)).toBe('off');
    expect(parseConcurrencyOption('1')).toBe('off');
    expect(parseConcurrencyOption(4)).toBe(4);
    expect(parseConcurrencyOption('4')).toBe(4);
  });

  it('should reject invalid values', () => {
    expect(() => parseConcurrencyOption(0)).toThrow(
      'Invalid --concurrency value: 0. Use auto, off or a positive integer.'
    );
    expect(() => parseConcurrencyOption(-1)).toThrow(
      'Invalid --concurrency value: -1. Use auto, off or a positive integer.'
    );
    expect(() => parseConcurrencyOption(1.5)).toThrow(
      'Invalid --concurrency value: 1.5. Use auto, off or a positive integer.'
    );
    expect(() => parseConcurrencyOption('abc')).toThrow(
      'Invalid --concurrency value: "abc". Use auto, off or a positive integer.'
    );
    expect(() => parseConcurrencyOption('0')).toThrow(
      'Invalid --concurrency value: "0". Use auto, off or a positive integer.'
    );
    expect(() => parseConcurrencyOption('-1')).toThrow(
      'Invalid --concurrency value: "-1". Use auto, off or a positive integer.'
    );
  });

  it('should size the pool', () => {
    expect(resolvePoolSize('off')).toBe(1);
    expect(resolvePoolSize(3)).toBe(3);
    expect(resolvePoolSize('auto', () => 8)).toBe(7);
    expect(resolvePoolSize('auto', () => 1)).toBe(1);
  });

  it('should count physical cores capped by available parallelism', () => {
    const eightLogicalCpus = [
      { packageId: '0', coreId: '0' },
      { packageId: '0', coreId: '0' },
      { packageId: '0', coreId: '1' },
      { packageId: '0', coreId: '1' },
      { packageId: '0', coreId: '2' },
      { packageId: '0', coreId: '2' },
      { packageId: '0', coreId: '3' },
      { packageId: '0', coreId: '3' },
    ];
    vi.spyOn(os, 'availableParallelism').mockReturnValue(8);
    expect(getPhysicalCoreCount(() => eightLogicalCpus)).toBe(4);
    vi.spyOn(os, 'availableParallelism').mockReturnValue(2);
    expect(getPhysicalCoreCount(() => eightLogicalCpus)).toBe(2);
  });

  it('should fall back to available parallelism', () => {
    vi.spyOn(os, 'availableParallelism').mockReturnValue(6);
    expect(getPhysicalCoreCount(() => null)).toBe(6);
  });
});
