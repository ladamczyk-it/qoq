import { db } from '../platform/db';

export interface IPage {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getPage = (id: string) => db.find<IPage>('content_page', id);

export const renamePage = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('page: name is required');

  return db.update<IPage>('content_page', id, { name: name.trim(), updatedAt: new Date() });
};
