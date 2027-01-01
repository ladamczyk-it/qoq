import { db } from '../platform/db';

export interface IFaq {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getFaq = (id: string) => db.find<IFaq>('content_faq', id);

export const renameFaq = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('faq: name is required');

  return db.update<IFaq>('content_faq', id, { name: name.trim(), updatedAt: new Date() });
};
