import { db } from '../platform/db';

export interface ISearch {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getSearch = (id: string) => db.find<ISearch>('catalog_search', id);

export const renameSearch = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('search: name is required');

  return db.update<ISearch>('catalog_search', id, { name: name.trim(), updatedAt: new Date() });
};
