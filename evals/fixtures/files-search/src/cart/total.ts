export type CartItem = { cents: number; quantity: number };

export const cartTotal = (items: CartItem[]): string => {
  const cents = items.reduce((sum, item) => sum + item.cents * item.quantity, 0);
  return (cents / 100).toFixed(2);
};
