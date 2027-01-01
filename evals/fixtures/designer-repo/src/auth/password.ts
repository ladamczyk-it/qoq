import { db } from '../platform/db';

export interface IPassword {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getPassword = (id: string) => db.find<IPassword>('auth_password', id);

export const renamePassword = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('password: name is required');

  return db.update<IPassword>('auth_password', id, { name: name.trim(), updatedAt: new Date() });
};
