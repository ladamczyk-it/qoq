import { db } from '../platform/db';

export interface IConsent {
  id: string;
  name: string;
  updatedAt: Date;
}

export const getConsent = (id: string) => db.find<IConsent>('customers_consent', id);

export const renameConsent = async (id: string, name: string) => {
  if (!name.trim()) throw new Error('consent: name is required');

  return db.update<IConsent>('customers_consent', id, { name: name.trim(), updatedAt: new Date() });
};
