import { db } from '../platform/db';

export interface IMenu {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getMenu = (id: string) => db.find<IMenu>('content_menu', id);

export const renameMenu = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('menu: name is required');

  return db.update<IMenu>('content_menu', id, { name: name.trim(), updatedAt: new Date() });
};
