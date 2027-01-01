import { db } from '../platform/db';

export interface INotes {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getNotes = (id: string) => db.find<INotes>('customers_notes', id);

export const renameNotes = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('notes: name is required');

  return db.update<INotes>('customers_notes', id, { name: name.trim(), updatedAt: new Date() });
};
