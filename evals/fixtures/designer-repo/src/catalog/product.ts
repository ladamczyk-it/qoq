import { db } from '../platform/db';

export interface IProduct {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getProduct = (id: string) => db.find<IProduct>('catalog_product', id);

export const renameProduct = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('product: name is required');

  return db.update<IProduct>('catalog_product', id, { name: name.trim(), updatedAt: new Date() });
};
