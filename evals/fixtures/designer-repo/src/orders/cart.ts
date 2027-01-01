import { db } from '../platform/db';

export interface ICart {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getCart = (id: string) => db.find<ICart>('orders_cart', id);

export const renameCart = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('cart: name is required');

  return db.update<ICart>('orders_cart', id, { name: name.trim(), updatedAt: new Date() });
};
