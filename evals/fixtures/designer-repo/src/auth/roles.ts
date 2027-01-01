import { db } from '../platform/db';

export interface IRoles {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getRoles = (id: string) => db.find<IRoles>('auth_roles', id);

export const renameRoles = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('roles: name is required');

  return db.update<IRoles>('auth_roles', id, { name: name.trim(), updatedAt: new Date() });
};
