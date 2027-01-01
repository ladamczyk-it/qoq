import { db } from '../platform/db';

export interface ILabel {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getLabel = (id: string) => db.find<ILabel>('shipping_label', id);

export const renameLabel = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('label: name is required');

  return db.update<ILabel>('shipping_label', id, { name: name.trim(), updatedAt: new Date() });
};
