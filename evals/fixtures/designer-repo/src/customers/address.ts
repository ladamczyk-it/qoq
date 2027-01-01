import { db } from '../platform/db';

export interface IAddress {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getAddress = (id: string) => db.find<IAddress>('customers_address', id);

export const renameAddress = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('address: name is required');

  return db.update<IAddress>('customers_address', id, { name: name.trim(), updatedAt: new Date() });
};
