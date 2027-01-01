import { db } from '../platform/db';

export interface IToken {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getToken = (id: string) => db.find<IToken>('auth_token', id);

export const renameToken = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('token: name is required');

  return db.update<IToken>('auth_token', id, { name: name.trim(), updatedAt: new Date() });
};
