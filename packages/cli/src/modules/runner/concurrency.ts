import { readdirSync, readFileSync } from 'fs';
import os from 'os';
import { join } from 'path';

export type TConcurrencyOption = 'auto' | 'off' | number;

const POSITIVE_INTEGER_TEXT = /^[1-9]\d*$/;

const readOption = (raw: unknown): TConcurrencyOption | undefined => {
  let option: TConcurrencyOption | undefined;
  const count = typeof raw === 'string' && POSITIVE_INTEGER_TEXT.test(raw) ? Number(raw) : raw;
  if (raw === undefined || raw === 'auto') {
    option = 'auto';
  } else if (raw === 'off') {
    option = 'off';
  } else if (typeof count === 'number' && Number.isInteger(count) && count > 0) {
    option = count === 1 ? 'off' : count;
  }
  return option;
};

export const parseConcurrencyOption = (raw: unknown): TConcurrencyOption => {
  const option = readOption(raw);
  if (option === undefined) {
    throw new Error(
      `Invalid --concurrency value: ${JSON.stringify(raw)}. Use auto, off or a positive integer.`
    );
  }
  return option;
};

const CPU_DIRECTORY = '/sys/devices/system/cpu';

const readLinuxTopology = (): Array<{ packageId: string; coreId: string }> | null => {
  if (process.platform !== 'linux') {
    return null;
  }
  try {
    const cpuNames = readdirSync(CPU_DIRECTORY).filter((name) => /^cpu\d+$/.test(name));
    if (cpuNames.length === 0) {
      return null;
    }
    return cpuNames.map((cpuName) => {
      const topologyDirectory = join(CPU_DIRECTORY, cpuName, 'topology');
      return {
        packageId: readFileSync(join(topologyDirectory, 'physical_package_id'), 'utf8').trim(),
        coreId: readFileSync(join(topologyDirectory, 'core_id'), 'utf8').trim(),
      };
    });
  } catch {
    return null;
  }
};

// Sysfs lists cgroup-hidden host cores too, so the count is capped at what this process may use.
export const getPhysicalCoreCount = (
  readTopology: () => Array<{ packageId: string; coreId: string }> | null = readLinuxTopology
): number => {
  const topology = readTopology();
  if (topology === null) {
    return os.availableParallelism();
  }
  const distinctCores = new Set(topology.map(({ packageId, coreId }) => `${packageId}:${coreId}`));
  return Math.min(distinctCores.size, os.availableParallelism());
};

export const resolvePoolSize = (
  option: TConcurrencyOption,
  cores: () => number = getPhysicalCoreCount
): number => {
  if (option === 'off') {
    return 1;
  }
  if (option === 'auto') {
    return Math.max(1, cores() - 1);
  }
  return option;
};
