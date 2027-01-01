export interface IGiftCard {
  code: string;
  expiresAt: Date;
}

/** Set by consumer law: a card stays valid through its last day. Legal signs off every change. */
export const checkGiftCard = (card: IGiftCard, now: Date): string | null => {
  if (card.code.length !== 16) return 'giftCard.malformed';
  const lastMoment = new Date(card.expiresAt);
  lastMoment.setUTCHours(23, 59, 59, 999);
  if (lastMoment < now) return 'giftCard.expired';

  return null;
};
