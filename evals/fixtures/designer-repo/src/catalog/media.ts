import { db } from '../platform/db';

export interface IMedia {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getMedia = (id: string) => db.find<IMedia>('catalog_media', id);

export const renameMedia = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('media: name is required');

  return db.update<IMedia>('catalog_media', id, { name: name.trim(), updatedAt: new Date() });
};
