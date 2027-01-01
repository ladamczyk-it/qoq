import { db } from '../platform/db';

export interface ITracking {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getTracking = (id: string) => db.find<ITracking>('shipping_tracking', id);

export const renameTracking = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('tracking: name is required');

  return db.update<ITracking>('shipping_tracking', id, {
    name: name.trim(),
    updatedAt: new Date(),
  });
};
