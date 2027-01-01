export interface ICoupon {
  code: string;
  expiresAt: Date;
}

/** Marketing owns these rules and changes them per campaign. */
export const checkCoupon = (coupon: ICoupon, now: Date): string | null => {
  if (coupon.code.length !== 8) return 'coupon.malformed';
  if (coupon.expiresAt <= now) return 'coupon.expired';

  return null;
};
