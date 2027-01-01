import { db } from '../platform/db';

export interface IHistory {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getHistory = (id: string) => db.find<IHistory>('orders_history', id);

export const renameHistory = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('history: name is required');

  return db.update<IHistory>('orders_history', id, { name: name.trim(), updatedAt: new Date() });
};
