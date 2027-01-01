import { db } from '../platform/db';

export interface IZone {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getZone = (id: string) => db.find<IZone>('shipping_zone', id);

export const renameZone = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('zone: name is required');

  return db.update<IZone>('shipping_zone', id, { name: name.trim(), updatedAt: new Date() });
};
