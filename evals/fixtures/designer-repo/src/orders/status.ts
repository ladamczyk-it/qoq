import { db } from '../platform/db';

export interface IStatus {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getStatus = (id: string) => db.find<IStatus>('orders_status', id);

export const renameStatus = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('status: name is required');

  return db.update<IStatus>('orders_status', id, { name: name.trim(), updatedAt: new Date() });
};
