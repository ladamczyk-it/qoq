import { db } from '../platform/db';

export interface ISession {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getSession = (id: string) => db.find<ISession>('auth_session', id);

export const renameSession = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('session: name is required');

  return db.update<ISession>('auth_session', id, { name: name.trim(), updatedAt: new Date() });
};
