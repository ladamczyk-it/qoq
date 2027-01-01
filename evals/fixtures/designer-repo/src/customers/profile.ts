import { db } from '../platform/db';

export interface IProfile {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getProfile = (id: string) => db.find<IProfile>('customers_profile', id);

export const renameProfile = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('profile: name is required');

  return db.update<IProfile>('customers_profile', id, { name: name.trim(), updatedAt: new Date() });
};
