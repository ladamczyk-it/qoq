import { db } from '../platform/db';

export interface ISegment {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getSegment = (id: string) => db.find<ISegment>('customers_segment', id);

export const renameSegment = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('segment: name is required');

  return db.update<ISegment>('customers_segment', id, { name: name.trim(), updatedAt: new Date() });
};
