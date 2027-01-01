import { db } from '../platform/db';

export interface IBrand {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getBrand = (id: string) => db.find<IBrand>('catalog_brand', id);

export const renameBrand = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('brand: name is required');

  return db.update<IBrand>('catalog_brand', id, { name: name.trim(), updatedAt: new Date() });
};
