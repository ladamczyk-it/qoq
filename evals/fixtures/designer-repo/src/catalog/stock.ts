import { db } from '../platform/db';

export interface IStock {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getStock = (id: string) => db.find<IStock>('catalog_stock', id);

export const renameStock = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('stock: name is required');

  return db.update<IStock>('catalog_stock', id, { name: name.trim(), updatedAt: new Date() });
};
