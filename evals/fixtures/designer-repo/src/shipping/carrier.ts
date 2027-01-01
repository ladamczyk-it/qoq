import { db } from '../platform/db';

export interface ICarrier {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getCarrier = (id: string) => db.find<ICarrier>('shipping_carrier', id);

export const renameCarrier = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('carrier: name is required');

  return db.update<ICarrier>('shipping_carrier', id, { name: name.trim(), updatedAt: new Date() });
};
