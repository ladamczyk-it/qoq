import { db } from '../platform/db';

export interface ICheckout {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getCheckout = (id: string) => db.find<ICheckout>('orders_checkout', id);

export const renameCheckout = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('checkout: name is required');

  return db.update<ICheckout>('orders_checkout', id, { name: name.trim(), updatedAt: new Date() });
};
