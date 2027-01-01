import { db } from '../platform/db';

export interface IBanner {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getBanner = (id: string) => db.find<IBanner>('content_banner', id);

export const renameBanner = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('banner: name is required');

  return db.update<IBanner>('content_banner', id, { name: name.trim(), updatedAt: new Date() });
};
