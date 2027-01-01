import { db } from '../platform/db';

export interface ICategory {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getCategory = (id: string) => db.find<ICategory>('catalog_category', id);

export const renameCategory = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('category: name is required');

  return db.update<ICategory>('catalog_category', id, { name: name.trim(), updatedAt: new Date() });
};
